import sqlite3
from collections.abc import Generator
from pathlib import Path

from app.models import (
    Claim,
    ClaimStatusHistory,
    InsurancePolicy,
    Policyholder,
    Reimbursement,
    User,
    UserSession,
)
from sqlalchemy import event
from sqlalchemy.engine import Engine
from sqlmodel import Session, SQLModel, create_engine

DATABASE_PATH = Path(__file__).resolve().parent.parent / "claim_desk.db"
DATABASE_URL = f"sqlite:///{DATABASE_PATH.as_posix()}"

MODEL_CLASSES: tuple[type[SQLModel], ...] = (
    Policyholder,
    InsurancePolicy,
    Claim,
    ClaimStatusHistory,
    Reimbursement,
    User,
    UserSession,
)


def _enable_sqlite_foreign_keys(
    dbapi_connection: sqlite3.Connection,
    _: object,
) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def create_database_engine(database_url: str) -> Engine:
    engine = create_engine(
        database_url,
        connect_args={"check_same_thread": False, "timeout": 30},
    )
    event.listen(engine, "connect", _enable_sqlite_foreign_keys)
    return engine


engine = create_database_engine(DATABASE_URL)


def create_db_and_tables(database_engine: Engine) -> None:
    SQLModel.metadata.create_all(database_engine)


def get_session() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session
