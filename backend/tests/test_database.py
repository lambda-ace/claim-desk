from datetime import date
from decimal import Decimal

import main
import pytest
from app.database import normalize_database_url, resolve_database_url
from app.models import (
    Claim,
    ClaimStatus,
    ClaimStatusHistory,
    InsurancePolicy,
    Policyholder,
)
from fastapi.testclient import TestClient
from sqlalchemy import Enum as SqlEnum
from sqlalchemy import inspect
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select


def test_database_tables_are_created(database_engine: Engine) -> None:
    table_names = set(inspect(database_engine).get_table_names())

    assert table_names == {
        "claim",
        "claimstatushistory",
        "insurancepolicy",
        "policyholder",
        "reimbursement",
        "user",
        "user_session",
    }


def test_policyholders_can_be_inserted_and_retrieved(
    session: Session,
) -> None:
    policyholder = Policyholder(
        full_name="Taylor Example",
        email="taylor@example.test",
        phone="555-0100",
    )
    session.add(policyholder)
    session.commit()

    retrieved = session.exec(
        select(Policyholder).where(Policyholder.full_name == "Taylor Example")
    ).one()

    assert retrieved.id is not None
    assert retrieved.email == "taylor@example.test"
    assert retrieved.phone == "555-0100"


def test_insurance_policies_reference_policyholders(
    session: Session,
) -> None:
    policyholder = Policyholder(full_name="Morgan Example")
    policy = InsurancePolicy(
        policyholder=policyholder,
        policy_number="POL-100",
        policy_type="home",
        coverage_limit=Decimal("250000.00"),
    )
    session.add(policy)
    session.commit()
    session.refresh(policy)

    assert policy.id is not None
    assert policy.policyholder_id == policyholder.id


def test_claims_reference_insurance_policies(session: Session) -> None:
    policyholder = Policyholder(full_name="Jordan Example")
    policy = InsurancePolicy(
        policyholder=policyholder,
        policy_number="POL-200",
        policy_type="auto",
        coverage_limit=Decimal("50000.00"),
    )
    claim = Claim(
        policy=policy,
        claim_number="CLM-200",
        incident_date=date(2025, 5, 10),
        claimed_amount=Decimal("1250.00"),
    )
    session.add(claim)
    session.commit()
    session.refresh(claim)

    assert claim.id is not None
    assert claim.policy_id == policy.id


def test_status_history_references_claims(session: Session) -> None:
    policyholder = Policyholder(full_name="Casey Example")
    policy = InsurancePolicy(
        policyholder=policyholder,
        policy_number="POL-300",
        policy_type="travel",
        coverage_limit=Decimal("10000.00"),
    )
    claim = Claim(
        policy=policy,
        claim_number="CLM-300",
        incident_date=date(2025, 6, 15),
        claimed_amount=Decimal("500.00"),
    )
    history = ClaimStatusHistory(
        claim=claim,
        new_status=ClaimStatus.SUBMITTED,
    )
    session.add(history)
    session.commit()
    session.refresh(history)

    assert history.id is not None
    assert history.claim_id == claim.id
    assert history.previous_status is None


def test_claim_status_enum_mapping_and_history_sequence(
    session: Session,
) -> None:
    status_type = Claim.__table__.c.status.type
    previous_status_type = ClaimStatusHistory.__table__.c.previous_status.type
    new_status_type = ClaimStatusHistory.__table__.c.new_status.type

    assert isinstance(status_type, SqlEnum)
    assert status_type.name == "claimstatus"
    assert status_type.enums == [
        "submitted",
        "under_review",
        "approved",
        "rejected",
        "closed",
    ]
    assert previous_status_type is new_status_type
    assert previous_status_type is status_type

    policyholder = Policyholder(full_name="Morgan Example")
    policy = InsurancePolicy(
        policyholder=policyholder,
        policy_number="POL-350",
        policy_type="travel",
        coverage_limit=Decimal("5000.00"),
    )
    claim = Claim(
        policy=policy,
        claim_number="CLM-350",
        incident_date=date(2025, 8, 10),
        claimed_amount=Decimal("450.00"),
    )
    initial_history = ClaimStatusHistory(
        claim=claim,
        new_status=ClaimStatus.SUBMITTED,
    )
    session.add(initial_history)
    session.commit()
    session.refresh(initial_history)

    subsequent_history = ClaimStatusHistory(
        claim=claim,
        previous_status=ClaimStatus.SUBMITTED,
        new_status=ClaimStatus.UNDER_REVIEW,
    )
    session.add(subsequent_history)
    session.commit()
    session.refresh(subsequent_history)

    assert initial_history.previous_status is None
    assert initial_history.new_status == ClaimStatus.SUBMITTED
    assert subsequent_history.previous_status == ClaimStatus.SUBMITTED
    assert subsequent_history.new_status == ClaimStatus.UNDER_REVIEW


def test_relationships_work_in_both_directions(session: Session) -> None:
    policyholder = Policyholder(full_name="Riley Example")
    policy = InsurancePolicy(
        policyholder=policyholder,
        policy_number="POL-400",
        policy_type="property",
        coverage_limit=Decimal("300000.00"),
    )
    claim = Claim(
        policy=policy,
        claim_number="CLM-400",
        incident_date=date(2025, 7, 20),
        claimed_amount=Decimal("750.00"),
    )
    history = ClaimStatusHistory(
        claim=claim,
        new_status=ClaimStatus.SUBMITTED,
    )
    session.add(history)
    session.commit()

    assert policyholder.policies == [policy]
    assert policy.policyholder == policyholder
    assert policy.claims == [claim]
    assert claim.policy == policy
    assert claim.status_history == [history]
    assert history.claim == claim


def test_duplicate_policy_numbers_are_rejected(session: Session) -> None:
    policyholder = Policyholder(full_name="Avery Example")
    session.add(policyholder)
    session.commit()

    session.add(
        InsurancePolicy(
            policyholder_id=policyholder.id,
            policy_number="POL-DUPLICATE",
            policy_type="home",
            coverage_limit=Decimal("100000.00"),
        )
    )
    session.commit()

    session.add(
        InsurancePolicy(
            policyholder_id=policyholder.id,
            policy_number="POL-DUPLICATE",
            policy_type="auto",
            coverage_limit=Decimal("50000.00"),
        )
    )
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_duplicate_claim_numbers_are_rejected(session: Session) -> None:
    policyholder = Policyholder(full_name="Drew Example")
    policy = InsurancePolicy(
        policyholder=policyholder,
        policy_number="POL-500",
        policy_type="home",
        coverage_limit=Decimal("100000.00"),
    )
    session.add(policy)
    session.commit()

    session.add(
        Claim(
            policy_id=policy.id,
            claim_number="CLM-DUPLICATE",
            incident_date=date(2025, 8, 1),
            claimed_amount=Decimal("100.00"),
        )
    )
    session.commit()

    session.add(
        Claim(
            policy_id=policy.id,
            claim_number="CLM-DUPLICATE",
            incident_date=date(2025, 8, 2),
            claimed_amount=Decimal("200.00"),
        )
    )
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_foreign_key_constraints_prevent_orphaned_records(
    session: Session,
) -> None:
    orphan_policy = InsurancePolicy(
        policyholder_id=999,
        policy_number="POL-ORPHAN",
        policy_type="home",
        coverage_limit=Decimal("100000.00"),
    )
    session.add(orphan_policy)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()

    orphan_claim = Claim(
        policy_id=999,
        claim_number="CLM-ORPHAN",
        incident_date=date(2025, 9, 1),
        claimed_amount=Decimal("100.00"),
    )
    session.add(orphan_claim)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()

    orphan_history = ClaimStatusHistory(
        claim_id=999,
        new_status=ClaimStatus.SUBMITTED,
    )
    session.add(orphan_history)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_invalid_monetary_amounts_are_rejected(session: Session) -> None:
    policyholder = Policyholder(full_name="Jamie Example")
    session.add(policyholder)
    session.commit()

    invalid_policy = InsurancePolicy(
        policyholder_id=policyholder.id,
        policy_number="POL-INVALID",
        policy_type="home",
        coverage_limit=Decimal(0),
    )
    session.add(invalid_policy)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()

    valid_policy = InsurancePolicy(
        policyholder_id=policyholder.id,
        policy_number="POL-VALID",
        policy_type="home",
        coverage_limit=Decimal("100000.00"),
    )
    session.add(valid_policy)
    session.commit()

    invalid_claim = Claim(
        policy_id=valid_policy.id,
        claim_number="CLM-INVALID",
        incident_date=date(2025, 10, 1),
        claimed_amount=Decimal(-1),
    )
    session.add(invalid_claim)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_claim_status_defaults_to_submitted() -> None:
    claim = Claim(
        policy_id=1,
        claim_number="CLM-DEFAULT",
        incident_date=date(2025, 11, 1),
        claimed_amount=Decimal("100.00"),
    )

    assert claim.status == ClaimStatus.SUBMITTED


def test_valid_claim_statuses_are_persisted(session: Session) -> None:
    policyholder = Policyholder(full_name="Skyler Example")
    policy = InsurancePolicy(
        policyholder=policyholder,
        policy_number="POL-600",
        policy_type="home",
        coverage_limit=Decimal("200000.00"),
    )
    session.add(policy)
    session.commit()

    for index, status in enumerate(ClaimStatus):
        session.add(
            Claim(
                policy_id=policy.id,
                claim_number=f"CLM-STATUS-{index}",
                incident_date=date(2025, 12, 1),
                claimed_amount=Decimal("100.00"),
                status=status,
            )
        )
    session.commit()

    persisted = session.exec(select(Claim).where(Claim.policy_id == policy.id)).all()

    assert {claim.status for claim in persisted} == set(ClaimStatus)


def test_health_endpoint_still_works(
    database_engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(main, "engine", database_engine)

    with TestClient(main.app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_ready_endpoint_checks_schema_revision(
    database_engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    with database_engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL)"
        )
        connection.exec_driver_sql(
            "INSERT INTO alembic_version VALUES ('m008_claim_status_enum')"
        )
    monkeypatch.setattr(main, "engine", database_engine)

    with TestClient(main.app) as client:
        ready_response = client.get("/ready")
        assert ready_response.status_code == 200
        assert ready_response.json() == {"status": "ready"}

        with database_engine.begin() as connection:
            connection.exec_driver_sql(
                "UPDATE alembic_version SET version_num='m005_baseline'"
            )
        stale_response = client.get("/ready")

    assert stale_response.status_code == 503
    assert stale_response.json() == {
        "detail": {
            "code": "SCHEMA_NOT_READY",
            "message": "Database schema is not ready",
        }
    }


def test_database_url_normalization_preserves_parameters() -> None:
    normalized = normalize_database_url(
        "postgresql://user:pass@host/db?sslmode=require&channel_binding=require"
    )

    assert normalized == (
        "postgresql+psycopg://user:pass@host/db?sslmode=require&channel_binding=require"
    )


def test_production_requires_postgresql_database_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("CLAIM_DESK_ENVIRONMENT", "production")
    monkeypatch.delenv("DATABASE_URL", raising=False)

    with pytest.raises(ValueError, match="DATABASE_URL is required"):
        resolve_database_url()


def test_runtime_database_uses_pooled_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    pooled_url = (
        "postgresql://runtime-user:runtime-secret@pooler.example.test/"
        "claimdesk?sslmode=require"
    )
    monkeypatch.setenv("CLAIM_DESK_ENVIRONMENT", "production")
    monkeypatch.setenv("DATABASE_URL", pooled_url)
    monkeypatch.setenv(
        "MIGRATION_DATABASE_URL",
        "postgresql://migration-user:migration-secret@direct.example.test/"
        "claimdesk?sslmode=require",
    )

    resolved = resolve_database_url()

    assert resolved == (
        "postgresql+psycopg://runtime-user:runtime-secret@pooler.example.test/"
        "claimdesk?sslmode=require"
    )
