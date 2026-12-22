from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import case, func, update
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlmodel import Session, select

from app.models import (
    Claim,
    Reimbursement,
    ReimbursementStatus,
    utc_now,
)
from app.schemas.reimbursements import (
    ReimbursementAggregateSummary,
    ReimbursementCreate,
    ReimbursementRead,
    ReimbursementSummaryRead,
)

ZERO = Decimal("0.00")
CENT = Decimal("0.01")


def _total_reimbursed(session: Session, claim_id: int) -> Decimal:
    total = session.exec(
        select(func.coalesce(func.sum(Reimbursement.amount), ZERO)).where(
            Reimbursement.claim_id == claim_id
        )
    ).one()
    return Decimal(total).quantize(CENT)


def _reimbursement_status(
    approved_amount: Decimal | None,
    total_reimbursed: Decimal,
) -> ReimbursementStatus:
    if approved_amount is None:
        return ReimbursementStatus.NOT_APPROVED
    if total_reimbursed == ZERO:
        return ReimbursementStatus.NOT_REIMBURSED
    if total_reimbursed == approved_amount:
        return ReimbursementStatus.FULLY_REIMBURSED
    return ReimbursementStatus.PARTIALLY_REIMBURSED


def reimbursement_to_read(
    reimbursement: Reimbursement,
    claim_number: str,
) -> ReimbursementRead:
    return ReimbursementRead.model_validate(
        {
            **reimbursement.model_dump(),
            "claim_number": claim_number,
        }
    )


def get_reimbursement_summary(
    session: Session,
    claim_id: int,
) -> ReimbursementSummaryRead:
    claim = session.get(Claim, claim_id)
    if claim is None:
        raise HTTPException(status_code=404, detail="Claim not found")

    total_reimbursed = _total_reimbursed(session, claim_id)
    remaining_amount = (
        max(ZERO, claim.approved_amount - total_reimbursed)
        if claim.approved_amount is not None
        else None
    )
    return ReimbursementSummaryRead(
        claim_id=claim_id,
        approved_amount=claim.approved_amount,
        total_reimbursed=total_reimbursed,
        remaining_amount=remaining_amount,
        reimbursement_status=_reimbursement_status(
            claim.approved_amount,
            total_reimbursed,
        ),
    )


def create_reimbursement(
    session: Session,
    claim_id: int,
    payload: ReimbursementCreate,
) -> tuple[Reimbursement, ReimbursementSummaryRead]:
    existing_total = (
        select(func.coalesce(func.sum(Reimbursement.amount), ZERO))
        .where(Reimbursement.claim_id == Claim.id)
        .scalar_subquery()
    )
    try:
        connection = session.connection()
        connection.exec_driver_sql("BEGIN IMMEDIATE")
        result = session.exec(
            update(Claim)
            .where(
                Claim.id == claim_id,
                Claim.status == "approved",
                Claim.approved_amount.is_not(None),
                Claim.approved_amount - existing_total >= payload.amount,
            )
            .values(updated_at=utc_now())
        )
    except OperationalError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail="The database is busy; retry the payment",
        ) from None

    if result.rowcount != 1:
        session.expire_all()
        current = session.get(Claim, claim_id)
        if current is None:
            session.rollback()
            raise HTTPException(status_code=404, detail="Claim not found")
        if current.status != "approved":
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail="Reimbursements require an approved claim",
            )
        if current.approved_amount is None:
            session.rollback()
            raise HTTPException(
                status_code=409,
                detail="This claim has no approved amount",
            )
        outstanding = max(
            ZERO,
            current.approved_amount - _total_reimbursed(session, claim_id),
        )
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Payment exceeds outstanding amount of {outstanding}",
        )

    reimbursement = Reimbursement(
        claim_id=claim_id,
        amount=payload.amount,
        payment_date=payload.payment_date,
        payment_reference=payload.payment_reference,
    )
    try:
        session.add(reimbursement)
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail="A payment reference already exists for this claim",
        ) from None
    except Exception:
        session.rollback()
        raise

    session.refresh(reimbursement)
    summary = get_reimbursement_summary(session, claim_id)
    return reimbursement, summary


def list_claim_reimbursements(
    session: Session,
    claim_id: int,
    offset: int,
    limit: int,
) -> tuple[list[Reimbursement], int]:
    claim = session.get(Claim, claim_id)
    if claim is None:
        raise HTTPException(status_code=404, detail="Claim not found")

    count = session.exec(
        select(func.count())
        .select_from(Reimbursement)
        .where(Reimbursement.claim_id == claim_id)
    ).one()
    items = session.exec(
        select(Reimbursement)
        .where(Reimbursement.claim_id == claim_id)
        .order_by(Reimbursement.payment_date, Reimbursement.id)
        .offset(offset)
        .limit(limit)
    ).all()
    return list(items), count


def list_reimbursements(
    session: Session,
    offset: int,
    limit: int,
) -> tuple[list[tuple[Reimbursement, str]], int]:
    count = session.exec(select(func.count()).select_from(Reimbursement)).one()
    rows = session.exec(
        select(Reimbursement, Claim.claim_number)
        .join(Claim, Reimbursement.claim_id == Claim.id)
        .order_by(Reimbursement.payment_date, Reimbursement.id)
        .offset(offset)
        .limit(limit)
    ).all()
    return [(row[0], row[1]) for row in rows], count


def get_reimbursement_aggregate_summary(
    session: Session,
) -> ReimbursementAggregateSummary:
    per_claim = (
        select(
            Claim.approved_amount.label("approved"),
            func.coalesce(
                func.sum(Reimbursement.amount),
                ZERO,
            ).label("reimbursed"),
        )
        .select_from(Claim)
        .outerjoin(
            Reimbursement,
            Reimbursement.claim_id == Claim.id,
        )
        .where(Claim.approved_amount.is_not(None))
        .group_by(Claim.id, Claim.approved_amount)
        .subquery()
    )

    row = session.exec(
        select(
            func.coalesce(func.sum(per_claim.c.approved), ZERO),
            func.coalesce(func.sum(per_claim.c.reimbursed), ZERO),
            func.coalesce(
                func.sum(per_claim.c.approved - per_claim.c.reimbursed),
                ZERO,
            ),
            func.coalesce(
                func.sum(
                    case(
                        (per_claim.c.reimbursed == ZERO, 1),
                        else_=0,
                    )
                ),
                0,
            ),
            func.coalesce(
                func.sum(
                    case(
                        (
                            (per_claim.c.reimbursed > ZERO)
                            & (per_claim.c.reimbursed < per_claim.c.approved),
                            1,
                        ),
                        else_=0,
                    )
                ),
                0,
            ),
            func.coalesce(
                func.sum(
                    case(
                        (
                            per_claim.c.reimbursed == per_claim.c.approved,
                            1,
                        ),
                        else_=0,
                    )
                ),
                0,
            ),
        )
    ).one()

    return ReimbursementAggregateSummary(
        total_approved_amount=Decimal(row[0]).quantize(CENT),
        total_reimbursed_amount=Decimal(row[1]).quantize(CENT),
        total_outstanding_amount=Decimal(row[2]).quantize(CENT),
        number_of_claims_awaiting_reimbursement=int(row[3]),
        number_of_partially_reimbursed_claims=int(row[4]),
        number_of_fully_reimbursed_claims=int(row[5]),
    )
