from app.models import User, UserRole, UserSession, utc_now
from app.schemas.users import UserCreate, UserPatch
from app.security import hash_password
from fastapi import HTTPException
from sqlalchemy import func, update
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select


def create_user(session: Session, payload: UserCreate) -> User:
    email = payload.email.strip().lower()
    user = User(
        email=email,
        full_name=payload.full_name,
        password_hash=hash_password(payload.temporary_password),
        role=payload.role,
        is_active=True,
        must_change_password=True,
    )
    session.add(user)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail="A user with this email already exists",
        ) from None
    session.refresh(user)
    return user


def list_users(
    session: Session,
    offset: int,
    limit: int,
) -> tuple[list[User], int]:
    total = session.exec(select(func.count()).select_from(User)).one()
    items = session.exec(
        select(User).order_by(User.id).offset(offset).limit(limit)
    ).all()
    return list(items), total


def get_user(session: Session, user_id: int) -> User:
    user = session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def _active_admin_count(session: Session, excluding_user_id: int) -> int:
    statement = (
        select(func.count())
        .select_from(User)
        .where(
            User.role == UserRole.ADMIN,
            User.is_active.is_(True),
            User.id != excluding_user_id,
        )
    )
    return session.exec(statement).one()


def update_user(
    session: Session,
    user_id: int,
    payload: UserPatch,
    acting_admin_id: int,
) -> User:
    user = get_user(session, user_id)
    update_data = payload.model_dump(exclude_unset=True)

    if user_id == acting_admin_id:
        if update_data.get("is_active") is False:
            raise HTTPException(
                status_code=403,
                detail="You cannot deactivate your own account",
            )
        if update_data.get("role") not in (None, UserRole.ADMIN):
            raise HTTPException(
                status_code=403,
                detail="You cannot demote your own administrator account",
            )

    new_role = update_data.get("role", user.role)
    new_active = update_data.get("is_active", user.is_active)
    if (
        user.role == UserRole.ADMIN
        and (new_role != UserRole.ADMIN or not new_active)
        and _active_admin_count(session, user.id) == 0
    ):
        raise HTTPException(
            status_code=409,
            detail="The last active administrator cannot be changed",
        )

    for field_name, value in update_data.items():
        setattr(user, field_name, value)
    user.updated_at = utc_now()

    if not user.is_active:
        session.exec(
            update(UserSession)
            .where(UserSession.user_id == user.id)
            .where(UserSession.revoked_at.is_(None))
            .values(revoked_at=utc_now())
        )

    session.add(user)
    session.commit()
    session.refresh(user)
    return user
