from typing import Annotated

from app.api.dependencies import (
    require_business_user,
    require_csrf,
    require_finance,
)
from app.database import get_session
from app.schemas import (
    PaginatedResponse,
    ReimbursementAggregateSummary,
    ReimbursementCreate,
    ReimbursementCreateResponse,
    ReimbursementRead,
    ReimbursementSummaryRead,
)
from app.services import (
    create_reimbursement,
    get_claim,
    get_reimbursement_aggregate_summary,
    get_reimbursement_summary,
    list_claim_reimbursements,
    list_reimbursements,
    reimbursement_to_read,
)
from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

router = APIRouter(
    prefix="/api/v1",
    tags=["Reimbursements"],
    dependencies=[Depends(require_business_user)],
)


@router.post(
    "/claims/{claim_id}/reimbursements",
    status_code=201,
    response_model=ReimbursementCreateResponse,
    dependencies=[Depends(require_finance), Depends(require_csrf)],
)
def create_reimbursement_endpoint(
    claim_id: int,
    payload: ReimbursementCreate,
    session: Annotated[Session, Depends(get_session)],
) -> ReimbursementCreateResponse:
    reimbursement, summary = create_reimbursement(
        session,
        claim_id,
        payload,
    )
    claim = get_claim(session, claim_id)
    return ReimbursementCreateResponse(
        reimbursement=reimbursement_to_read(
            reimbursement,
            claim.claim_number,
        ),
        summary=summary,
    )


@router.get(
    "/claims/{claim_id}/reimbursements",
    response_model=PaginatedResponse[ReimbursementRead],
)
def list_claim_reimbursements_endpoint(
    claim_id: int,
    session: Annotated[Session, Depends(get_session)],
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> PaginatedResponse[ReimbursementRead]:
    claim = get_claim(session, claim_id)
    items, total = list_claim_reimbursements(
        session,
        claim_id,
        offset,
        limit,
    )
    return PaginatedResponse(
        items=[reimbursement_to_read(item, claim.claim_number) for item in items],
        total=total,
        offset=offset,
        limit=limit,
    )


@router.get(
    "/claims/{claim_id}/reimbursement-summary",
    response_model=ReimbursementSummaryRead,
)
def get_reimbursement_summary_endpoint(
    claim_id: int,
    session: Annotated[Session, Depends(get_session)],
) -> ReimbursementSummaryRead:
    return get_reimbursement_summary(session, claim_id)


@router.get(
    "/reimbursements",
    response_model=PaginatedResponse[ReimbursementRead],
)
def list_reimbursements_endpoint(
    session: Annotated[Session, Depends(get_session)],
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> PaginatedResponse[ReimbursementRead]:
    rows, total = list_reimbursements(session, offset, limit)
    return PaginatedResponse(
        items=[
            reimbursement_to_read(reimbursement, claim_number)
            for reimbursement, claim_number in rows
        ],
        total=total,
        offset=offset,
        limit=limit,
    )


@router.get(
    "/reimbursements/summary",
    response_model=ReimbursementAggregateSummary,
)
def get_reimbursement_aggregate_summary_endpoint(
    session: Annotated[Session, Depends(get_session)],
) -> ReimbursementAggregateSummary:
    return get_reimbursement_aggregate_summary(session)
