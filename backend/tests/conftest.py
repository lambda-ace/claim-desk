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
    with TestClient(main.app) as client:
        yield client
    main.app.dependency_overrides.clear()
