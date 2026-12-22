from fastapi import HTTPException
from sqlalchemy import func
from sqlmodel import Session, select

from app.models import Policyholder
from app.schemas.policyholders import PolicyholderCreate


def create_policyholder(
    session: Session,
    payload: PolicyholderCreate,
) -> Policyholder:
    policyholder = Policyholder(**payload.model_dump())
    session.add(policyholder)
    session.commit()
    session.refresh(policyholder)
    return policyholder


def get_policyholder(
    session: Session,
    policyholder_id: int,
) -> Policyholder:
    policyholder = session.get(Policyholder, policyholder_id)
    if policyholder is None:
        raise HTTPException(status_code=404, detail="Policyholder not found")
    return policyholder


def list_policyholders(
    session: Session,
    offset: int,
    limit: int,
) -> tuple[list[Policyholder], int]:
    total = session.exec(select(func.count()).select_from(Policyholder)).one()
    items = session.exec(
        select(Policyholder).order_by(Policyholder.id).offset(offset).limit(limit)
    ).all()
    return list(items), total
