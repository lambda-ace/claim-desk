from typing import Annotated

from app.database import get_session
from app.models import ClaimStatus
from app.schemas import (
    ClaimCreate,
    ClaimPatch,
    ClaimRead,
    PaginatedResponse,
)
from app.services import (
    create_claim,
    get_claim,
    list_claims,
    update_claim,
)
from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

router = APIRouter(prefix="/api/v1/claims", tags=["Claims"])


@router.post("", status_code=201, response_model=ClaimRead)
def create_claim_endpoint(
    payload: ClaimCreate,
    session: Annotated[Session, Depends(get_session)],
) -> ClaimRead:
    claim = create_claim(session, payload)
    return ClaimRead.model_validate(claim)


@router.get("", response_model=PaginatedResponse[ClaimRead])
def list_claims_endpoint(
    session: Annotated[Session, Depends(get_session)],
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    policy_id: Annotated[int | None, Query(gt=0)] = None,
    status: ClaimStatus | None = None,
) -> PaginatedResponse[ClaimRead]:
    items, total = list_claims(
        session,
        offset,
        limit,
        policy_id,
        status,
    )
    return PaginatedResponse(
        items=[ClaimRead.model_validate(item) for item in items],
        total=total,
        offset=offset,
        limit=limit,
    )


@router.get("/{claim_id}", response_model=ClaimRead)
def get_claim_endpoint(
    claim_id: int,
    session: Annotated[Session, Depends(get_session)],
) -> ClaimRead:
    claim = get_claim(session, claim_id)
    return ClaimRead.model_validate(claim)


@router.patch("/{claim_id}", response_model=ClaimRead)
def update_claim_endpoint(
    claim_id: int,
    payload: ClaimPatch,
    session: Annotated[Session, Depends(get_session)],
) -> ClaimRead:
    claim = update_claim(session, claim_id, payload)
    return ClaimRead.model_validate(claim)
