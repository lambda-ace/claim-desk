from typing import Annotated

from app.api.dependencies import (
    require_business_user,
    require_claims_handler,
    require_csrf,
)
from app.database import get_session
from app.schemas import (
    InsurancePolicyCreate,
    InsurancePolicyRead,
    PaginatedResponse,
)
from app.services import create_policy, get_policy, list_policies
from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

router = APIRouter(
    prefix="/api/v1/policies",
    tags=["Insurance policies"],
    dependencies=[Depends(require_business_user)],
)


@router.post(
    "",
    status_code=201,
    response_model=InsurancePolicyRead,
    dependencies=[Depends(require_claims_handler), Depends(require_csrf)],
)
def create_policy_endpoint(
    payload: InsurancePolicyCreate,
    session: Annotated[Session, Depends(get_session)],
) -> InsurancePolicyRead:
    policy = create_policy(session, payload)
    return InsurancePolicyRead.model_validate(policy)


@router.get("", response_model=PaginatedResponse[InsurancePolicyRead])
def list_policies_endpoint(
    session: Annotated[Session, Depends(get_session)],
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    policyholder_id: Annotated[int | None, Query(gt=0)] = None,
) -> PaginatedResponse[InsurancePolicyRead]:
    items, total = list_policies(
        session,
        offset,
        limit,
        policyholder_id,
    )
    return PaginatedResponse(
        items=[InsurancePolicyRead.model_validate(item) for item in items],
        total=total,
        offset=offset,
        limit=limit,
    )


@router.get("/{policy_id}", response_model=InsurancePolicyRead)
def get_policy_endpoint(
    policy_id: int,
    session: Annotated[Session, Depends(get_session)],
) -> InsurancePolicyRead:
    policy = get_policy(session, policy_id)
    return InsurancePolicyRead.model_validate(policy)
