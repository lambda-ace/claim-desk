from app.models import Claim, ClaimStatus, InsurancePolicy, utc_now
from app.schemas.claims import ClaimCreate, ClaimPatch
from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select


def create_claim(session: Session, payload: ClaimCreate) -> Claim:
    if session.get(InsurancePolicy, payload.policy_id) is None:
        raise HTTPException(
            status_code=404,
            detail="Referenced insurance policy not found",
        )

    claim = Claim(**payload.model_dump())
    session.add(claim)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail="A claim with this claim number already exists",
        ) from None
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
        claim.claimed_amount = update_data["claimed_amount"]

    claim.updated_at = utc_now()
    session.add(claim)
    session.commit()
    session.refresh(claim)
    return claim
