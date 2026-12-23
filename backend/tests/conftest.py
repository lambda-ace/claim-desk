import sys
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.engine import Engine
from sqlmodel import Session

BACKEND_DIRECTORY = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIRECTORY))

import main
from app.database import create_database_engine, create_db_and_tables, get_session
from app.models import User, UserRole
from app.security import hash_password
from app.services import demo_rate_limiter, login_rate_limiter

ADMIN_EMAIL = "admin@example.test"
ADMIN_PASSWORD = "a-long-fictional-password"


@pytest.fixture
def database_engine(tmp_path: Path) -> Iterator[Engine]:
    database_url = f"sqlite:///{(tmp_path / 'claim_desk.db').as_posix()}"
    engine = create_database_engine(database_url)
    create_db_and_tables(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def session(database_engine: Engine) -> Iterator[Session]:
    with Session(database_engine) as database_session:
        yield database_session


@pytest.fixture(autouse=True)
def reset_login_rate_limiter() -> Iterator[None]:
    login_rate_limiter.clear()
    demo_rate_limiter.clear()
    yield
    login_rate_limiter.clear()
    demo_rate_limiter.clear()


@pytest.fixture
def api_client(
    database_engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> Iterator[TestClient]:
    monkeypatch.setattr(main, "engine", database_engine)

    def override_get_session() -> Iterator[Session]:
        with Session(database_engine) as database_session:
            yield database_session

    main.app.dependency_overrides[get_session] = override_get_session
    with Session(database_engine) as database_session:
        database_session.add(
            User(
                email=ADMIN_EMAIL,
                full_name="Admin Example",
                password_hash=hash_password(ADMIN_PASSWORD),
                role=UserRole.ADMIN,
                is_active=True,
                must_change_password=False,
            )
        )
        database_session.commit()

    with TestClient(main.app) as client:
        login_response = client.post(
            "/api/v1/auth/login",
            json={
                "email": ADMIN_EMAIL,
                "password": ADMIN_PASSWORD,
            },
        )
        assert login_response.status_code == 200
        csrf_response = client.get("/api/v1/auth/csrf")
        assert csrf_response.status_code == 200
        client.headers["X-CSRF-Token"] = csrf_response.json()["csrf_token"]
        yield client
    main.app.dependency_overrides.clear()


@pytest.fixture
def unauthenticated_api_client(
    database_engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> Iterator[TestClient]:
    monkeypatch.setattr(main, "engine", database_engine)

    def override_get_session() -> Iterator[Session]:
        with Session(database_engine) as database_session:
            yield database_session

    main.app.dependency_overrides[get_session] = override_get_session
    with TestClient(main.app) as client:
        yield client
    main.app.dependency_overrides.clear()
