from typing import Annotated

from app.api.dependencies import require_admin, require_csrf
from app.database import get_session
from app.models import User
from app.schemas import (
    PaginatedResponse,
    UserCreate,
    UserPatch,
    UserRead,
)
from app.services import create_user, get_user, list_users, update_user
from fastapi import APIRouter, Depends, Query
from sqlmodel import Session

router = APIRouter(
    prefix="/api/v1/users",
    tags=["User management"],
)


@router.post(
    "",
    status_code=201,
    response_model=UserRead,
    dependencies=[Depends(require_admin), Depends(require_csrf)],
)
def create_user_endpoint(
    payload: UserCreate,
    session: Annotated[Session, Depends(get_session)],
) -> UserRead:
    return UserRead.model_validate(create_user(session, payload))


@router.get(
    "",
    response_model=PaginatedResponse[UserRead],
    dependencies=[Depends(require_admin)],
)
def list_users_endpoint(
    session: Annotated[Session, Depends(get_session)],
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> PaginatedResponse[UserRead]:
    items, total = list_users(session, offset, limit)
    return PaginatedResponse(
        items=[UserRead.model_validate(item) for item in items],
        total=total,
        offset=offset,
        limit=limit,
    )


@router.get(
    "/{user_id}",
    response_model=UserRead,
    dependencies=[Depends(require_admin)],
)
def get_user_endpoint(
    user_id: int,
    session: Annotated[Session, Depends(get_session)],
) -> UserRead:
    return UserRead.model_validate(get_user(session, user_id))


@router.patch(
    "/{user_id}",
    response_model=UserRead,
    dependencies=[Depends(require_admin), Depends(require_csrf)],
)
def update_user_endpoint(
    user_id: int,
    payload: UserPatch,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> UserRead:
    return UserRead.model_validate(update_user(session, user_id, payload, admin.id))
