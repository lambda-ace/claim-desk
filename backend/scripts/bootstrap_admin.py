import argparse
import getpass
import sqlite3
import sys
from pathlib import Path

from sqlmodel import Session, select

BACKEND_DIRECTORY = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIRECTORY))

from app.database import create_database_engine
from app.models import User, UserRole
from app.schemas.auth import normalize_email
from app.security import hash_password, validate_password


def require_m007(database: Path) -> None:
    if not database.exists():
        raise RuntimeError("Database file does not exist")
    connection = sqlite3.connect(database)
    try:
        row = connection.execute("SELECT version_num FROM alembic_version").fetchone()
    finally:
        connection.close()
    if row != ("m007_auth",):
        raise RuntimeError(
            "Database must be migrated to the M007 revision before "
            "creating the initial administrator"
        )


def prompt_for_admin() -> tuple[str, str, str]:
    email = normalize_email(input("Administrator email: "))
    full_name = input("Administrator full name: ").strip()
    if not full_name:
        raise ValueError("Administrator full name must not be blank")

    password = getpass.getpass("Administrator password: ")
    confirmation = getpass.getpass("Confirm administrator password: ")
    validate_password(password)
    if password != confirmation:
        raise ValueError("Password confirmation does not match")
    return email, full_name, password


def bootstrap(database: Path) -> None:
    require_m007(database)
    email, full_name, password = prompt_for_admin()
    engine = create_database_engine(f"sqlite:///{database.as_posix()}")
    try:
        with Session(engine) as session:
            active_admin = session.exec(
                select(User).where(
                    User.role == UserRole.ADMIN,
                    User.is_active.is_(True),
                )
            ).first()
            if active_admin is not None:
                raise RuntimeError("An active administrator already exists")

            session.add(
                User(
                    email=email,
                    full_name=full_name,
                    password_hash=hash_password(password),
                    role=UserRole.ADMIN,
                    is_active=True,
                    must_change_password=True,
                )
            )
            session.commit()
    finally:
        engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create the initial ClaimDesk administrator",
    )
    parser.add_argument(
        "--database",
        type=Path,
        default=BACKEND_DIRECTORY / "claim_desk.db",
    )
    args = parser.parse_args()
    try:
        bootstrap(args.database.resolve())
    except (RuntimeError, ValueError) as error:
        print(f"Error: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    print("Initial administrator created.")


if __name__ == "__main__":
    main()
