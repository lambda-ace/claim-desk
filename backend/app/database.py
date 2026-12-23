import os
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
LOCAL_DATABASE_URL = f"sqlite:///{DATABASE_PATH.as_posix()}"


def normalize_database_url(database_url: str) -> str:
    if database_url.startswith("postgres://"):
        return database_url.replace("postgres://", "postgresql+psycopg://", 1)
    if database_url.startswith("postgresql://"):
        return database_url.replace(
            "postgresql://",
            "postgresql+psycopg://",
            1,
        )
    if database_url.startswith("postgresql+psycopg2://"):
        return database_url.replace(
            "postgresql+psycopg2://",
            "postgresql+psycopg://",
            1,
        )
    return database_url


def resolve_database_url() -> str:
    environment = os.getenv("CLAIM_DESK_ENVIRONMENT", "development").strip()
    configured_url = os.getenv("DATABASE_URL")
    if configured_url:
        normalized = normalize_database_url(configured_url.strip())
        if environment.lower() == "production" and not normalized.startswith(
            "postgresql+psycopg://"
        ):
            raise ValueError("DATABASE_URL must be a PostgreSQL URL in production")
        return normalized
    if environment.lower() == "production":
        raise ValueError("DATABASE_URL is required in production")
    return LOCAL_DATABASE_URL


DATABASE_URL = resolve_database_url()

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
    normalized_url = normalize_database_url(database_url)
    if normalized_url.startswith("sqlite"):
        engine = create_engine(
            normalized_url,
            connect_args={"check_same_thread": False, "timeout": 30},
        )
        event.listen(engine, "connect", _enable_sqlite_foreign_keys)
        return engine

    if not normalized_url.startswith("postgresql+psycopg://"):
        raise ValueError("Only SQLite and PostgreSQL database URLs are supported")
    engine = create_engine(
        normalized_url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=5,
        pool_recycle=300,
        connect_args={"connect_timeout": 10},
    )
    return engine


engine = create_database_engine(DATABASE_URL)


def create_db_and_tables(database_engine: Engine) -> None:
    SQLModel.metadata.create_all(database_engine)


def get_session() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session
