from typing import Annotated

from app.api.dependencies import (
    require_business_user,
    require_claims_handler,
    require_csrf,
)
from app.database import get_session
from app.models import ClaimStatus
from app.schemas import (
    ClaimCreate,
    ClaimPatch,
    ClaimRead,
    ClaimStatusHistoryRead,
    ClaimTransition,
    PaginatedResponse,
)
from app.services import (
    claim_to_read,
    create_claim,
    get_claim,
    list_claim_history,
    list_claims,
    transition_claim,
    update_claim,
)
from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

router = APIRouter(
    prefix="/api/v1/claims",
    tags=["Claims"],
    dependencies=[Depends(require_business_user)],
)


@router.post(
    "",
    status_code=201,
    response_model=ClaimRead,
    dependencies=[Depends(require_claims_handler), Depends(require_csrf)],
)
def create_claim_endpoint(
    payload: ClaimCreate,
    session: Annotated[Session, Depends(get_session)],
) -> ClaimRead:
    claim = create_claim(session, payload)
    return claim_to_read(claim)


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
        items=[claim_to_read(item) for item in items],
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
    return claim_to_read(claim)


@router.patch(
    "/{claim_id}",
    response_model=ClaimRead,
    dependencies=[Depends(require_claims_handler), Depends(require_csrf)],
)
def update_claim_endpoint(
    claim_id: int,
    payload: ClaimPatch,
    session: Annotated[Session, Depends(get_session)],
) -> ClaimRead:
    claim = update_claim(session, claim_id, payload)
    return claim_to_read(claim)


@router.post(
    "/{claim_id}/transitions",
    response_model=ClaimRead,
    dependencies=[Depends(require_claims_handler), Depends(require_csrf)],
)
def transition_claim_endpoint(
    claim_id: int,
    payload: ClaimTransition,
    session: Annotated[Session, Depends(get_session)],
) -> ClaimRead:
    claim = transition_claim(session, claim_id, payload)
    return claim_to_read(claim)


@router.get(
    "/{claim_id}/history",
    response_model=PaginatedResponse[ClaimStatusHistoryRead],
)
def list_claim_history_endpoint(
    claim_id: int,
    session: Annotated[Session, Depends(get_session)],
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> PaginatedResponse[ClaimStatusHistoryRead]:
    items, total = list_claim_history(session, claim_id, offset, limit)
    return PaginatedResponse(
        items=[ClaimStatusHistoryRead.model_validate(item) for item in items],
        total=total,
        offset=offset,
        limit=limit,
    )
