from datetime import date
from decimal import Decimal

from app.models import (
    Claim,
    ClaimStatus,
    InsurancePolicy,
    Policyholder,
    User,
    UserRole,
)
from app.security import hash_password
from fastapi.testclient import TestClient
from sqlmodel import Session

PASSWORD = "a-long-fictional-password"


def add_user(
    session: Session,
    email: str,
    role: UserRole,
) -> User:
    user = User(
        email=email,
        full_name="Role Example",
        password_hash=hash_password(PASSWORD),
        role=role,
        is_active=True,
        must_change_password=False,
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user


def login_as(
    client: TestClient,
    email: str,
) -> TestClient:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": PASSWORD},
    )
    assert response.status_code == 200
    csrf = client.get("/api/v1/auth/csrf")
    assert csrf.status_code == 200
    client.headers["X-CSRF-Token"] = csrf.json()["csrf_token"]
    return client


def add_approved_claim(session: Session) -> Claim:
    holder = Policyholder(full_name="Finance Holder")
    session.add(holder)
    session.flush()
    policy = InsurancePolicy(
        policyholder_id=holder.id,
        policy_number="POL-FINANCE",
        policy_type="home",
        coverage_limit=Decimal("100000.00"),
    )
    session.add(policy)
    session.flush()
    claim = Claim(
        policy_id=policy.id,
        claim_number="CLM-FINANCE",
        incident_date=date(2026, 1, 1),
        claimed_amount=Decimal("1250.00"),
        approved_amount=Decimal("1000.00"),
        status=ClaimStatus.APPROVED,
    )
    session.add(claim)
    session.commit()
    session.refresh(claim)
    return claim


def test_claims_handler_can_manage_claims_but_not_reimbursements(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, "handler@example.test", UserRole.CLAIMS_HANDLER)
    login_as(unauthenticated_api_client, "handler@example.test")

    assert unauthenticated_api_client.get("/api/v1/policyholders").status_code == 200
    assert (
        unauthenticated_api_client.post(
            "/api/v1/policyholders",
            json={"full_name": "Handler Created"},
        ).status_code
        == 201
    )

    claim = add_approved_claim(session)
    denied = unauthenticated_api_client.post(
        f"/api/v1/claims/{claim.id}/reimbursements",
        json={"amount": "100.00", "payment_date": "2026-01-02"},
    )
    assert denied.status_code == 403


def test_finance_can_record_reimbursement_but_not_claim_management(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, "finance@example.test", UserRole.FINANCE)
    claim = add_approved_claim(session)
    login_as(unauthenticated_api_client, "finance@example.test")

    denied = unauthenticated_api_client.post(
        "/api/v1/policyholders",
        json={"full_name": "Finance Created"},
    )
    assert denied.status_code == 403

    created = unauthenticated_api_client.post(
        f"/api/v1/claims/{claim.id}/reimbursements",
        json={"amount": "100.00", "payment_date": "2026-01-02"},
    )
    assert created.status_code == 201


def test_read_only_can_read_but_cannot_modify(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, "readonly@example.test", UserRole.READ_ONLY)
    login_as(unauthenticated_api_client, "readonly@example.test")

    assert unauthenticated_api_client.get("/api/v1/policyholders").status_code == 200
    denied = unauthenticated_api_client.post(
        "/api/v1/policyholders",
        json={"full_name": "Read Only Created"},
    )
    assert denied.status_code == 403


def test_non_admin_cannot_manage_users(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, "handler-users@example.test", UserRole.CLAIMS_HANDLER)
    login_as(unauthenticated_api_client, "handler-users@example.test")

    response = unauthenticated_api_client.get("/api/v1/users")
    assert response.status_code == 403


def test_last_active_admin_cannot_self_demote_or_deactivate(
    api_client: TestClient,
) -> None:
    me = api_client.get("/api/v1/auth/me")
    admin_id = me.json()["id"]

    demote = api_client.patch(
        f"/api/v1/users/{admin_id}",
        json={"role": "read_only"},
    )
    assert demote.status_code == 403

    deactivate = api_client.patch(
        f"/api/v1/users/{admin_id}",
        json={"is_active": False},
    )
    assert deactivate.status_code == 403
