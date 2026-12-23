from typing import Annotated

from app.database import get_session
from app.models import User, UserRole, UserSession
from app.services import get_active_session, get_authenticated_user
from fastapi import Depends, HTTPException, Request
from sqlmodel import Session


def _unauthenticated() -> HTTPException:
    return HTTPException(
        status_code=401,
        detail={
            "code": "UNAUTHENTICATED",
            "message": "Authentication is required",
        },
    )


def get_current_session(
    request: Request,
    session: Annotated[Session, Depends(get_session)],
) -> UserSession:
    from app.config import settings

    raw_token = request.cookies.get(settings.cookie_name)
    if raw_token is None:
        raise _unauthenticated()
    try:
        return get_active_session(session, raw_token)
    except HTTPException:
        raise _unauthenticated() from None


def get_current_user(
    user_session: Annotated[UserSession, Depends(get_current_session)],
    session: Annotated[Session, Depends(get_session)],
) -> User:
    return get_authenticated_user(session, user_session)


def require_business_user(
    user: Annotated[User, Depends(get_current_user)],
) -> User:
    if user.must_change_password:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "PASSWORD_CHANGE_REQUIRED",
                "message": "A password change is required before using the application",
            },
        )
    return user


def require_roles(*roles: UserRole):
    def dependency(
        user: Annotated[User, Depends(require_business_user)],
    ) -> User:
        if user.role not in roles:
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "FORBIDDEN",
                    "message": "This role cannot perform this operation",
                },
            )
        return user

    return dependency


require_admin = require_roles(UserRole.ADMIN)
require_claims_handler = require_roles(
    UserRole.ADMIN,
    UserRole.CLAIMS_HANDLER,
)
require_finance = require_roles(
    UserRole.ADMIN,
    UserRole.FINANCE,
)


def require_csrf(
    request: Request,
    user_session: Annotated[UserSession, Depends(get_current_session)],
) -> None:
    from app.security import constant_time_equal

    submitted = request.headers.get("X-CSRF-Token")
    if submitted is None or not constant_time_equal(
        submitted,
        user_session.csrf_token,
    ):
        raise HTTPException(
            status_code=403,
            detail={
                "code": "CSRF_INVALID",
                "message": "A valid CSRF token is required",
            },
        )
