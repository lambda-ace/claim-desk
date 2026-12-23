from typing import Annotated

from app.api.dependencies import (
    require_business_user,
    require_claims_handler,
    require_csrf,
)
from app.database import get_session
from app.schemas import (
    PaginatedResponse,
    PolicyholderCreate,
    PolicyholderRead,
)
from app.services import (
    create_policyholder,
    get_policyholder,
    list_policyholders,
)
from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

router = APIRouter(
    prefix="/api/v1/policyholders",
    tags=["Policyholders"],
    dependencies=[Depends(require_business_user)],
)


@router.post(
    "",
    status_code=201,
    response_model=PolicyholderRead,
    dependencies=[Depends(require_claims_handler), Depends(require_csrf)],
)
def create_policyholder_endpoint(
    payload: PolicyholderCreate,
    session: Annotated[Session, Depends(get_session)],
) -> PolicyholderRead:
    policyholder = create_policyholder(session, payload)
    return PolicyholderRead.model_validate(policyholder)


@router.get("", response_model=PaginatedResponse[PolicyholderRead])
def list_policyholders_endpoint(
    session: Annotated[Session, Depends(get_session)],
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> PaginatedResponse[PolicyholderRead]:
    items, total = list_policyholders(session, offset, limit)
    return PaginatedResponse(
        items=[PolicyholderRead.model_validate(item) for item in items],
        total=total,
        offset=offset,
        limit=limit,
    )


@router.get("/{policyholder_id}", response_model=PolicyholderRead)
def get_policyholder_endpoint(
    policyholder_id: int,
    session: Annotated[Session, Depends(get_session)],
) -> PolicyholderRead:
    policyholder = get_policyholder(session, policyholder_id)
    return PolicyholderRead.model_validate(policyholder)
