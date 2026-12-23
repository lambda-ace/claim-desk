import argparse
import getpass
import sys
from pathlib import Path

from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import Session, select

BACKEND_DIRECTORY = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIRECTORY))

from app.database import create_database_engine, normalize_database_url
from app.models import User, UserRole
from app.schemas.auth import normalize_email
from app.security import hash_password, validate_password


def require_m008(engine: Engine) -> None:
    with engine.connect() as connection:
        row = connection.exec_driver_sql(
            "SELECT version_num FROM alembic_version"
        ).fetchone()
    if row != ("m008_claim_status_enum",):
        raise RuntimeError(
            "Database must be migrated to the M008 revision before "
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


def bootstrap_database_url(database_url: str) -> None:
    engine = create_database_engine(database_url)
    try:
        require_m008(engine)
        email, full_name, password = prompt_for_admin()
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


def bootstrap(database: Path) -> None:
    if not database.exists():
        raise RuntimeError("Database file does not exist")
    bootstrap_database_url(f"sqlite:///{database.as_posix()}")


def prompt_for_database_url() -> str:
    database_url = getpass.getpass(
        "Neon PostgreSQL connection string (input hidden): "
    ).strip()
    normalized = normalize_database_url(database_url)
    if not normalized.startswith("postgresql+psycopg://"):
        raise ValueError("Remote bootstrap requires a PostgreSQL connection string")
    return normalized


def bootstrap_remote() -> None:
    database_url = prompt_for_database_url()
    bootstrap_database_url(database_url)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create the initial ClaimDesk administrator",
    )
    source = parser.add_mutually_exclusive_group()
    source.add_argument(
        "--database",
        type=Path,
        default=BACKEND_DIRECTORY / "claim_desk.db",
    )
    source.add_argument(
        "--remote",
        action="store_true",
        help="prompt for a Neon PostgreSQL connection string",
    )
    args = parser.parse_args()
    try:
        if args.remote:
            bootstrap_remote()
        else:
            bootstrap(args.database.resolve())
    except (RuntimeError, ValueError, SQLAlchemyError) as error:
        print(f"Error: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    print("Initial administrator created.")


if __name__ == "__main__":
    main()
