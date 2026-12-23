from datetime import UTC, datetime, timedelta

from app.config import settings
from app.demo import DEMO_USER_EMAIL
from app.models import User, UserRole, UserSession, utc_now
from app.schemas.auth import ChangePasswordRequest, LoginRequest
from app.security import (
    LoginRateLimiter,
    RateLimitExceeded,
    generate_token,
    hash_password,
    hash_token,
    verify_password,
)
from fastapi import HTTPException
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

login_rate_limiter = LoginRateLimiter(
    max_attempts=settings.login_rate_limit_max,
    window_seconds=settings.login_rate_limit_window_seconds,
)
demo_rate_limiter = LoginRateLimiter(
    max_attempts=settings.demo_rate_limit_max,
    window_seconds=settings.demo_rate_limit_window_seconds,
)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _authentication_error() -> HTTPException:
    return HTTPException(
        status_code=401,
        detail={
            "code": "INVALID_CREDENTIALS",
            "message": "Invalid email or password",
        },
    )


def create_user_session(
    session: Session,
    user_id: int,
    *,
    lifetime_seconds: int | None = None,
) -> tuple[str, str, datetime]:
    raw_token = generate_token()
    csrf_token = generate_token()
    now = utc_now()
    expires_at = now + timedelta(
        seconds=lifetime_seconds or settings.session_lifetime_seconds,
    )
    user_session = UserSession(
        user_id=user_id,
        token_hash=hash_token(raw_token),
        csrf_token=csrf_token,
        created_at=now,
        expires_at=expires_at,
    )
    try:
        session.add(user_session)
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail="Unable to create authentication session",
        ) from None
    session.refresh(user_session)
    return raw_token, csrf_token, expires_at


def create_demo_session(
    session: Session,
    client_ip: str,
) -> tuple[User, str, str, datetime]:
    try:
        demo_rate_limiter.check_and_record(DEMO_USER_EMAIL, client_ip)
    except RateLimitExceeded:
        raise HTTPException(
            status_code=429,
            detail={
                "code": "DEMO_RATE_LIMITED",
                "message": "Demo access is temporarily unavailable.",
            },
        ) from None

    user = session.exec(
        select(User).where(User.email == DEMO_USER_EMAIL),
    ).first()
    if (
        user is None
        or not user.is_active
        or user.role != UserRole.READ_ONLY
        or user.must_change_password
    ):
        raise HTTPException(
            status_code=503,
            detail={
                "code": "DEMO_UNAVAILABLE",
                "message": "Demo access is unavailable.",
            },
        )

    demo_rate_limiter.reset(DEMO_USER_EMAIL, client_ip)
    raw_token, csrf_token, expires_at = create_user_session(
        session,
        user.id,
        lifetime_seconds=settings.demo_session_lifetime_seconds,
    )
    return user, raw_token, csrf_token, expires_at


def login_user(
    session: Session,
    payload: LoginRequest,
    client_ip: str,
) -> tuple[User, str, str, datetime]:
    email = payload.email.strip().lower()
    if email == DEMO_USER_EMAIL:
        raise _authentication_error()
    try:
        login_rate_limiter.check_and_record(email, client_ip)
    except RateLimitExceeded:
        raise HTTPException(
            status_code=429,
            detail={
                "code": "LOGIN_RATE_LIMITED",
                "message": "Too many login attempts. Try again later.",
            },
        ) from None

    user = session.exec(select(User).where(User.email == email)).first()
    if (
        user is None
        or not user.is_active
        or not verify_password(payload.password, user.password_hash)
    ):
        raise _authentication_error()

    login_rate_limiter.reset(email, client_ip)
    raw_token, csrf_token, expires_at = create_user_session(session, user.id)
    return user, raw_token, csrf_token, expires_at


def get_active_session(
    session: Session,
    raw_token: str,
) -> UserSession:
    token_hash = hash_token(raw_token)
    user_session = session.exec(
        select(UserSession).where(UserSession.token_hash == token_hash)
    ).first()
    now = utc_now()
    if user_session is None:
        raise _authentication_error()
    if user_session.revoked_at is not None:
        raise _authentication_error()
    if _as_utc(user_session.expires_at) <= now:
        raise _authentication_error()

    user = session.get(User, user_session.user_id)
    if user is None or not user.is_active:
        raise _authentication_error()
    return user_session


def get_authenticated_user(
    session: Session,
    user_session: UserSession,
) -> User:
    user = session.get(User, user_session.user_id)
    if user is None or not user.is_active:
        raise _authentication_error()
    return user


def revoke_session(
    session: Session,
    user_session: UserSession,
) -> None:
    user_session.revoked_at = utc_now()
    session.add(user_session)
    session.commit()


def change_password(
    session: Session,
    user: User,
    payload: ChangePasswordRequest,
) -> None:
    if not user.must_change_password:
        if payload.current_password is None:
            raise HTTPException(
                status_code=400,
                detail="Current password is required",
            )
        if not verify_password(payload.current_password, user.password_hash):
            raise HTTPException(
                status_code=400,
                detail="Current password is incorrect",
            )

    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    user.updated_at = utc_now()
    revoked_at = utc_now()
    session.add(user)
    session.exec(
        update(UserSession)
        .where(UserSession.user_id == user.id)
        .where(UserSession.revoked_at.is_(None))
        .values(revoked_at=revoked_at)
    )
    session.commit()
