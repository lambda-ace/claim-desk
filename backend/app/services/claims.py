from fastapi import HTTPException
from sqlalchemy import func, update
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlmodel import Session, select

from app.models import (
    Claim,
    ClaimStatus,
    ClaimStatusHistory,
    InsurancePolicy,
    Reimbursement,
    utc_now,
)
from app.schemas.claims import (
    ClaimCreate,
    ClaimPatch,
    ClaimRead,
    ClaimTransition,
)

CLAIM_TRANSITIONS: dict[ClaimStatus, tuple[ClaimStatus, ...]] = {
    ClaimStatus.SUBMITTED: (ClaimStatus.UNDER_REVIEW,),
    ClaimStatus.UNDER_REVIEW: (
        ClaimStatus.APPROVED,
        ClaimStatus.REJECTED,
    ),
    ClaimStatus.APPROVED: (ClaimStatus.CLOSED,),
    ClaimStatus.REJECTED: (ClaimStatus.CLOSED,),
    ClaimStatus.CLOSED: (),
}


def get_allowed_next_statuses(status: ClaimStatus) -> list[ClaimStatus]:
    return list(CLAIM_TRANSITIONS[status])


def is_transition_valid(
    current_status: ClaimStatus,
    new_status: ClaimStatus,
) -> bool:
    return new_status in CLAIM_TRANSITIONS[current_status]


def claim_to_read(claim: Claim) -> ClaimRead:
    return ClaimRead.model_validate(claim).model_copy(
        update={
            "allowed_next_statuses": get_allowed_next_statuses(claim.status),
        }
    )


def create_claim(session: Session, payload: ClaimCreate) -> Claim:
    if session.get(InsurancePolicy, payload.policy_id) is None:
        raise HTTPException(
            status_code=404,
            detail="Referenced insurance policy not found",
        )

    claim = Claim(**payload.model_dump())
    try:
        session.add(claim)
        session.flush()
        session.add(
            ClaimStatusHistory(
                claim_id=claim.id,
                previous_status=None,
                new_status=ClaimStatus.SUBMITTED,
                changed_at=claim.created_at,
            )
        )
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail="A claim with this claim number already exists",
        ) from None
    except Exception:
        session.rollback()
        raise
    session.refresh(claim)
    return claim


def get_claim(session: Session, claim_id: int) -> Claim:
    claim = session.get(Claim, claim_id)
    if claim is None:
        raise HTTPException(status_code=404, detail="Claim not found")
    return claim


def list_claims(
    session: Session,
    offset: int,
    limit: int,
    policy_id: int | None,
    status: ClaimStatus | None,
) -> tuple[list[Claim], int]:
    count_statement = select(func.count()).select_from(Claim)
    items_statement = select(Claim)

    if policy_id is not None:
        count_statement = count_statement.where(Claim.policy_id == policy_id)
        items_statement = items_statement.where(Claim.policy_id == policy_id)
    if status is not None:
        count_statement = count_statement.where(Claim.status == status)
        items_statement = items_statement.where(Claim.status == status)

    total = session.exec(count_statement).one()
    items = session.exec(
        items_statement.order_by(Claim.id).offset(offset).limit(limit)
    ).all()
    return list(items), total


def update_claim(
    session: Session,
    claim_id: int,
    payload: ClaimPatch,
) -> Claim:
    claim = get_claim(session, claim_id)
    update_data = payload.model_dump(exclude_unset=True)

    if "incident_date" in update_data:
        claim.incident_date = update_data["incident_date"]
    if "claimed_amount" in update_data:
        if (
            claim.approved_amount is not None
            and update_data["claimed_amount"] < claim.approved_amount
        ):
            raise HTTPException(
                status_code=409,
                detail="Claimed amount cannot be lower than approved amount",
            )
        claim.claimed_amount = update_data["claimed_amount"]

    claim.updated_at = utc_now()
    session.add(claim)
    session.commit()
    session.refresh(claim)
    return claim


def transition_claim(
    session: Session,
    claim_id: int,
    payload: ClaimTransition,
) -> Claim:
    claim = get_claim(session, claim_id)
    previous_status = claim.status

    new_status = payload.new_status
    if not is_transition_valid(previous_status, new_status):
        raise HTTPException(
            status_code=409,
            detail="This claim status transition is not permitted",
        )

    if (
        new_status == ClaimStatus.APPROVED
        and payload.approved_amount is not None
        and payload.approved_amount > claim.claimed_amount
    ):
        raise HTTPException(
            status_code=409,
            detail="Approved amount cannot exceed claimed amount",
        )

    if previous_status == ClaimStatus.APPROVED and new_status == ClaimStatus.CLOSED:
        session.rollback()
        try:
            connection = session.connection()
            connection.exec_driver_sql("BEGIN IMMEDIATE")
            claim = get_claim(session, claim_id)
        except OperationalError:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail="The database is busy; retry the transition",
            ) from None
        if claim.status != previous_status:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail="The claim status changed before this transition",
            )

    changed_at = utc_now()
    try:
        update_statement = (
            update(Claim)
            .where(
                Claim.id == claim_id,
                Claim.status == previous_status,
            )
            .values(status=new_status, updated_at=changed_at)
        )
        if new_status == ClaimStatus.APPROVED:
            update_statement = update_statement.values(
                approved_amount=payload.approved_amount
            )
        elif (
            previous_status == ClaimStatus.APPROVED and new_status == ClaimStatus.CLOSED
        ):
            existing_total = (
                select(func.coalesce(func.sum(Reimbursement.amount), 0))
                .where(Reimbursement.claim_id == Claim.id)
                .scalar_subquery()
            )
            update_statement = update_statement.where(
                Claim.approved_amount.is_not(None),
                Claim.approved_amount == existing_total,
            )

        result = session.exec(update_statement)
        if result.rowcount != 1:
            if (
                previous_status == ClaimStatus.APPROVED
                and new_status == ClaimStatus.CLOSED
            ):
                session.expire_all()
                current = session.get(Claim, claim_id)
                if current is None:
                    session.rollback()
                    raise HTTPException(status_code=404, detail="Claim not found")
                if current.status != ClaimStatus.APPROVED:
                    session.rollback()
                    raise HTTPException(
                        status_code=409,
                        detail="The claim status changed before this transition",
                    )
                if current.approved_amount is None:
                    session.rollback()
                    raise HTTPException(
                        status_code=409,
                        detail="A legacy approved claim requires reconciliation",
                    )
                session.rollback()
                raise HTTPException(
                    status_code=409,
                    detail="An approved claim can close only when fully reimbursed",
                )
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail="The claim status changed before this transition",
            )

        session.add(
            ClaimStatusHistory(
                claim_id=claim_id,
                previous_status=previous_status,
                new_status=new_status,
                approved_amount=(
                    payload.approved_amount
                    if new_status == ClaimStatus.APPROVED
                    else None
                ),
                changed_at=changed_at,
            )
        )
        session.commit()
    except HTTPException:
        raise
    except Exception:
        session.rollback()
        raise

    session.refresh(claim)
    return claim


def list_claim_history(
    session: Session,
    claim_id: int,
    offset: int,
    limit: int,
) -> tuple[list[ClaimStatusHistory], int]:
    get_claim(session, claim_id)

    count_statement = (
        select(func.count())
        .select_from(ClaimStatusHistory)
        .where(ClaimStatusHistory.claim_id == claim_id)
    )
    items_statement = select(ClaimStatusHistory).where(
        ClaimStatusHistory.claim_id == claim_id
    )

    total = session.exec(count_statement).one()
    items = session.exec(
        items_statement.order_by(
            ClaimStatusHistory.changed_at,
            ClaimStatusHistory.id,
        )
        .offset(offset)
        .limit(limit)
    ).all()
    return list(items), total
