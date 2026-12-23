import sys
from pathlib import Path

import pytest
from app.database import create_database_engine, create_db_and_tables
from app.demo import DEMO_USER_EMAIL
from app.models import (
    Claim,
    InsurancePolicy,
    Policyholder,
    Reimbursement,
    User,
    UserRole,
)
from app.security import hash_password
from sqlmodel import Session, select

BACKEND_DIRECTORY = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIRECTORY))

from scripts import seed_demo_data as seeder


def create_test_database(tmp_path: Path) -> str:
    database_url = f"sqlite:///{(tmp_path / 'seed.db').as_posix()}"
    engine = create_database_engine(database_url)
    create_db_and_tables(engine)
    engine.dispose()
    return database_url


def test_seeder_is_idempotent_and_preserves_administrator(tmp_path: Path) -> None:
    database_url = create_test_database(tmp_path)
    engine = create_database_engine(database_url)
    with Session(engine) as session:
        session.add(
            User(
                email="admin@example.test",
                full_name="Admin Example",
                password_hash=hash_password("a-long-fictional-password"),
                role=UserRole.ADMIN,
                is_active=True,
                must_change_password=False,
            ),
        )
        session.commit()
    engine.dispose()

    first = seeder.seed_demo_data(database_url)
    second = seeder.seed_demo_data(database_url)

    assert first.demo_user_inserted is True
    assert first.holders_inserted == 3
    assert first.policies_inserted == 3
    assert first.claims_inserted == 6
    assert second.demo_user_inserted is False
    assert second.holders_existing == 3
    assert second.policies_existing == 3
    assert second.claims_existing == 6

    engine = create_database_engine(database_url)
    with Session(engine) as session:
        admin = session.exec(
            select(User).where(User.email == "admin@example.test"),
        ).one()
        demo = session.exec(
            select(User).where(User.email == DEMO_USER_EMAIL),
        ).one()
        assert admin.role == UserRole.ADMIN
        assert demo.role == UserRole.READ_ONLY
        assert demo.is_active is True
        assert demo.must_change_password is False
    engine.dispose()


def test_seeder_rejects_unrelated_business_data(tmp_path: Path) -> None:
    database_url = create_test_database(tmp_path)
    engine = create_database_engine(database_url)
    with Session(engine) as session:
        session.add(Policyholder(full_name="Unrelated Customer"))
        session.commit()
    engine.dispose()

    with pytest.raises(RuntimeError, match="Unrelated policyholders"):
        seeder.seed_demo_data(database_url)

    engine = create_database_engine(database_url)
    with Session(engine) as session:
        assert session.exec(select(User)).all() == []
    engine.dispose()


def test_seeder_rolls_back_all_records_when_a_later_operation_fails(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    database_url = create_test_database(tmp_path)

    def fail_after_claim_inserts(*_: object) -> None:
        raise RuntimeError("forced history failure")

    monkeypatch.setattr(seeder, "_ensure_history", fail_after_claim_inserts)

    with pytest.raises(RuntimeError, match="forced history failure"):
        seeder.seed_demo_data(database_url)

    engine = create_database_engine(database_url)
    with Session(engine) as session:
        assert session.exec(select(User)).all() == []
        assert session.exec(select(Policyholder)).all() == []
        assert session.exec(select(InsurancePolicy)).all() == []
        assert session.exec(select(Claim)).all() == []
        assert session.exec(select(Reimbursement)).all() == []
    engine.dispose()


def test_seeder_rejects_conflicting_existing_demo_data(tmp_path: Path) -> None:
    database_url = create_test_database(tmp_path)
    seeder.seed_demo_data(database_url)

    engine = create_database_engine(database_url)
    with Session(engine) as session:
        holder = session.exec(
            select(Policyholder).where(
                Policyholder.email == "alex.morgan@example.test",
            ),
        ).one()
        holder.full_name = "Conflicting Name"
        session.add(holder)
        session.commit()
    engine.dispose()

    with pytest.raises(RuntimeError, match="conflicts"):
        seeder.seed_demo_data(database_url)


def test_seeder_rejects_conflicting_demo_account(tmp_path: Path) -> None:
    database_url = create_test_database(tmp_path)
    engine = create_database_engine(database_url)
    with Session(engine) as session:
        session.add(
            User(
                email=seeder.DEMO_USER_EMAIL,
                full_name=seeder.DEMO_USER_FULL_NAME,
                password_hash=hash_password("a-long-fictional-password"),
                role=UserRole.ADMIN,
                is_active=True,
                must_change_password=False,
            ),
        )
        session.commit()
    engine.dispose()

    with pytest.raises(RuntimeError, match="reserved demo account"):
        seeder.seed_demo_data(database_url)


def test_remote_main_never_resolves_local_database(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FakeEngine:
        def dispose(self) -> None:
            return None

    passed_urls: list[str] = []
    monkeypatch.setattr(
        sys,
        "argv",
        ["seed_demo_data.py", "--remote", "--confirm"],
    )
    monkeypatch.setattr(seeder, "getpass", lambda _: "postgresql://example.test/db")
    monkeypatch.setattr(seeder, "create_database_engine", lambda url: FakeEngine())
    monkeypatch.setattr(seeder, "_verify_remote_schema", lambda _: None)

    def capture_seed(database_url: str) -> seeder.SeedSummary:
        passed_urls.append(database_url)
        return seeder.SeedSummary()

    monkeypatch.setattr(seeder, "seed_demo_data", capture_seed)
    monkeypatch.setattr(
        seeder,
        "resolve_database_url",
        lambda: pytest.fail("remote mode resolved local database"),
    )

    seeder.main()

    assert passed_urls == ["postgresql+psycopg://example.test/db"]
