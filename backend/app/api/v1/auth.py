from typing import Annotated

from app.api.dependencies import (
    get_current_session,
    get_current_user,
    require_csrf,
)
from app.config import settings
from app.database import get_session
from app.models import User, UserSession
from app.schemas import (
    AuthUserRead,
    ChangePasswordRequest,
    CsrfResponse,
    DemoStatusResponse,
    LoginRequest,
    LoginResponse,
    MessageResponse,
)
from app.services import (
    change_password,
    create_demo_session,
    login_user,
    revoke_session,
)
from fastapi import APIRouter, Depends, Request, Response
from sqlmodel import Session

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


def _validate_origin(request: Request) -> None:
    origin = request.headers.get("Origin")
    if origin is None:
        return
    if origin.rstrip("/") not in settings.trusted_origins:
        from fastapi import HTTPException

        raise HTTPException(
            status_code=403,
            detail={
                "code": "ORIGIN_NOT_ALLOWED",
                "message": "This browser origin is not trusted",
            },
        )


def _set_session_cookie(
    response: Response,
    raw_token: str,
    *,
    lifetime_seconds: int | None = None,
) -> None:
    lifetime = lifetime_seconds or settings.session_lifetime_seconds
    response.set_cookie(
        key=settings.cookie_name,
        value=raw_token,
        max_age=lifetime,
        expires=lifetime,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )


@router.post("/login", response_model=LoginResponse)
def login_endpoint(
    request: Request,
    response: Response,
    payload: LoginRequest,
    session: Annotated[Session, Depends(get_session)],
) -> LoginResponse:
    _validate_origin(request)
    client_ip = request.client.host if request.client else "unknown"
    user, raw_token, _, _ = login_user(session, payload, client_ip)
    _set_session_cookie(response, raw_token)
    return LoginResponse(user=AuthUserRead.model_validate(user))


@router.get("/demo-status", response_model=DemoStatusResponse)
def demo_status_endpoint() -> DemoStatusResponse:
    return DemoStatusResponse(enabled=settings.demo_access_enabled)


@router.post("/demo", response_model=LoginResponse)
def demo_endpoint(
    request: Request,
    response: Response,
    session: Annotated[Session, Depends(get_session)],
) -> LoginResponse:
    _validate_origin(request)
    if not settings.demo_access_enabled:
        from fastapi import HTTPException

        raise HTTPException(
            status_code=503,
            detail={
                "code": "DEMO_UNAVAILABLE",
                "message": "Demo access is unavailable.",
            },
        )
    client_ip = request.client.host if request.client else "unknown"
    user, raw_token, _, _ = create_demo_session(session, client_ip)
    _set_session_cookie(
        response,
        raw_token,
        lifetime_seconds=settings.demo_session_lifetime_seconds,
    )
    return LoginResponse(user=AuthUserRead.model_validate(user))


@router.post("/logout", response_model=MessageResponse)
def logout_endpoint(
    response: Response,
    user_session: Annotated[UserSession, Depends(get_current_session)],
    _: Annotated[None, Depends(require_csrf)],
    session: Annotated[Session, Depends(get_session)],
) -> MessageResponse:
    revoke_session(session, user_session)
    response.delete_cookie(
        key=settings.cookie_name,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return MessageResponse(detail="Logged out")


@router.get("/me", response_model=AuthUserRead)
def me_endpoint(
    user: Annotated[User, Depends(get_current_user)],
) -> AuthUserRead:
    return AuthUserRead.model_validate(user)


@router.get("/csrf", response_model=CsrfResponse)
def csrf_endpoint(
    user_session: Annotated[UserSession, Depends(get_current_session)],
) -> CsrfResponse:
    return CsrfResponse(csrf_token=user_session.csrf_token)


@router.post("/change-password", response_model=MessageResponse)
def change_password_endpoint(
    response: Response,
    payload: ChangePasswordRequest,
    user: Annotated[User, Depends(get_current_user)],
    _: Annotated[None, Depends(require_csrf)],
    session: Annotated[Session, Depends(get_session)],
) -> MessageResponse:
    change_password(session, user, payload)
    response.delete_cookie(
        key=settings.cookie_name,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return MessageResponse(detail="Password changed")
