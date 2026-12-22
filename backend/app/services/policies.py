from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.models import InsurancePolicy, Policyholder
from app.schemas.policies import InsurancePolicyCreate


def create_policy(
    session: Session,
    payload: InsurancePolicyCreate,
) -> InsurancePolicy:
    if session.get(Policyholder, payload.policyholder_id) is None:
        raise HTTPException(
            status_code=404,
            detail="Referenced policyholder not found",
        )

    policy = InsurancePolicy(**payload.model_dump())
    session.add(policy)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail="A policy with this policy number already exists",
        ) from None
    session.refresh(policy)
    return policy


def get_policy(session: Session, policy_id: int) -> InsurancePolicy:
    policy = session.get(InsurancePolicy, policy_id)
    if policy is None:
        raise HTTPException(status_code=404, detail="Policy not found")
    return policy


def list_policies(
    session: Session,
    offset: int,
    limit: int,
    policyholder_id: int | None,
) -> tuple[list[InsurancePolicy], int]:
    count_statement = select(func.count()).select_from(InsurancePolicy)
    items_statement = select(InsurancePolicy)

    if policyholder_id is not None:
        count_statement = count_statement.where(
            InsurancePolicy.policyholder_id == policyholder_id
        )
        items_statement = items_statement.where(
            InsurancePolicy.policyholder_id == policyholder_id
        )

    total = session.exec(count_statement).one()
    items = session.exec(
        items_statement.order_by(InsurancePolicy.id).offset(offset).limit(limit)
    ).all()
    return list(items), total
