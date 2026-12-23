from dataclasses import replace
from datetime import date, timedelta
from decimal import Decimal

import pytest
from app.config import settings
from app.demo import DEMO_USER_EMAIL
from app.models import (
    Claim,
    ClaimStatus,
    InsurancePolicy,
    Policyholder,
    User,
    UserRole,
    UserSession,
    utc_now,
)
from app.security import hash_password
from fastapi.testclient import TestClient
from sqlmodel import Session, select

PASSWORD = "a-long-fictional-password"


def add_demo_user(session: Session) -> User:
    user = User(
        email=DEMO_USER_EMAIL,
        full_name="ClaimDesk Demo Visitor",
        password_hash=hash_password(PASSWORD),
        role=UserRole.READ_ONLY,
        is_active=True,
        must_change_password=False,
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user


def enable_demo(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.api.v1 import auth as auth_api
    from app.services import auth as auth_service

    enabled = replace(settings, demo_access_enabled=True)
    monkeypatch.setattr(auth_api, "settings", enabled)
    monkeypatch.setattr(auth_service, "settings", enabled)


def add_demo_claim(session: Session) -> Claim:
    holder = Policyholder(full_name="Demo Holder")
    session.add(holder)
    session.flush()
    policy = InsurancePolicy(
        policyholder_id=holder.id,
        policy_number="POL-DEMO-TEST",
        policy_type="home",
        coverage_limit=Decimal(100000),
    )
    session.add(policy)
    session.flush()
    claim = Claim(
        policy_id=policy.id,
        claim_number="CLM-DEMO-TEST",
        incident_date=date(2026, 1, 1),
        claimed_amount=Decimal(1200),
        approved_amount=Decimal(1000),
        status=ClaimStatus.APPROVED,
    )
    session.add(claim)
    session.commit()
    session.refresh(claim)
    return claim


def test_demo_disabled_by_default_and_status_reflects_configuration(
    unauthenticated_api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.api.v1 import auth as auth_api

    disabled = replace(settings, demo_access_enabled=False)
    monkeypatch.setattr(auth_api, "settings", disabled)

    assert unauthenticated_api_client.get(
        "/api/v1/auth/demo-status",
    ).json() == {"enabled": False}
    unavailable = unauthenticated_api_client.post("/api/v1/auth/demo")
    assert unavailable.status_code == 503
    assert unavailable.json()["detail"]["code"] == "DEMO_UNAVAILABLE"


def test_normal_login_cannot_create_session_for_dedicated_demo_user(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_demo_user(session)

    response = unauthenticated_api_client.post(
        "/api/v1/auth/login",
        json={"email": DEMO_USER_EMAIL, "password": PASSWORD},
    )

    assert response.status_code == 401
    assert session.exec(select(UserSession)).all() == []


def test_demo_session_has_read_only_role_and_thirty_minute_expiration(
    unauthenticated_api_client: TestClient,
    session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    enable_demo(monkeypatch)
    add_demo_user(session)

    response = unauthenticated_api_client.post("/api/v1/auth/demo")

    assert response.status_code == 200
    assert response.json()["user"]["role"] == "read_only"
    assert response.json()["user"]["email"] == DEMO_USER_EMAIL
    assert "password_hash" not in response.text
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie
    assert "SameSite=lax" in cookie
    assert "Max-Age=1800" in cookie

    user_session = session.exec(select(UserSession)).one()
    assert user_session.expires_at - user_session.created_at == timedelta(
        minutes=30,
    )
    assert unauthenticated_api_client.get("/api/v1/auth/me").status_code == 200


def test_demo_origin_validation_and_rate_limit(
    unauthenticated_api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    enable_demo(monkeypatch)
    origin = unauthenticated_api_client.post(
        "/api/v1/auth/demo",
        headers={"Origin": "http://evil.example.test"},
    )
    assert origin.status_code == 403
    assert origin.json()["detail"]["code"] == "ORIGIN_NOT_ALLOWED"

    for _ in range(5):
        unavailable = unauthenticated_api_client.post("/api/v1/auth/demo")
        assert unavailable.status_code == 503
    limited = unauthenticated_api_client.post("/api/v1/auth/demo")
    assert limited.status_code == 429
    assert limited.json()["detail"]["code"] == "DEMO_RATE_LIMITED"


def test_demo_logout_revokes_session(
    unauthenticated_api_client: TestClient,
    session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    enable_demo(monkeypatch)
    add_demo_user(session)
    assert unauthenticated_api_client.post("/api/v1/auth/demo").status_code == 200
    csrf = unauthenticated_api_client.get("/api/v1/auth/csrf")
    unauthenticated_api_client.headers["X-CSRF-Token"] = csrf.json()["csrf_token"]

    assert unauthenticated_api_client.post("/api/v1/auth/logout").status_code == 200
    assert unauthenticated_api_client.get("/api/v1/auth/me").status_code == 401


def test_demo_session_expiration_is_rejected(
    unauthenticated_api_client: TestClient,
    session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    enable_demo(monkeypatch)
    add_demo_user(session)
    assert unauthenticated_api_client.post("/api/v1/auth/demo").status_code == 200
    user_session = session.exec(select(UserSession)).one()
    user_session.created_at = utc_now() - timedelta(hours=1)
    user_session.expires_at = utc_now() - timedelta(seconds=1)
    session.add(user_session)
    session.commit()

    assert unauthenticated_api_client.get("/api/v1/auth/me").status_code == 401


def test_demo_session_cannot_modify_business_resources(
    unauthenticated_api_client: TestClient,
    session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    enable_demo(monkeypatch)
    add_demo_user(session)
    assert unauthenticated_api_client.post("/api/v1/auth/demo").status_code == 200
    csrf = unauthenticated_api_client.get("/api/v1/auth/csrf")
    unauthenticated_api_client.headers["X-CSRF-Token"] = csrf.json()["csrf_token"]

    requests = [
        (
            "post",
            "/api/v1/policyholders",
            {"full_name": "Demo Created"},
        ),
        (
            "post",
            "/api/v1/policies",
            {
                "policyholder_id": 1,
                "policy_number": "POL-DEMO-X",
                "policy_type": "home",
                "coverage_limit": "10000",
            },
        ),
        (
            "post",
            "/api/v1/claims",
            {
                "policy_id": 1,
                "claim_number": "CLM-DEMO-X",
                "incident_date": "2026-01-01",
                "claimed_amount": "100",
            },
        ),
        ("post", "/api/v1/users", {}),
    ]
    for method, path, payload in requests:
        response = getattr(unauthenticated_api_client, method)(path, json=payload)
        assert response.status_code == 403

    assert unauthenticated_api_client.get("/api/v1/users").status_code == 403


def test_demo_can_read_business_resources_but_cannot_change_claim(
    unauthenticated_api_client: TestClient,
    session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    enable_demo(monkeypatch)
    add_demo_user(session)
    claim = add_demo_claim(session)
    assert unauthenticated_api_client.post("/api/v1/auth/demo").status_code == 200
    csrf = unauthenticated_api_client.get("/api/v1/auth/csrf")
    unauthenticated_api_client.headers["X-CSRF-Token"] = csrf.json()["csrf_token"]

    read_paths = [
        "/api/v1/policyholders",
        "/api/v1/policies",
        "/api/v1/claims",
        f"/api/v1/claims/{claim.id}",
        f"/api/v1/claims/{claim.id}/history",
        "/api/v1/reimbursements",
        "/api/v1/reimbursements/summary",
    ]
    for path in read_paths:
        assert unauthenticated_api_client.get(path).status_code == 200

    denied_requests = [
        (
            "patch",
            f"/api/v1/claims/{claim.id}",
            {"claimed_amount": "1300"},
        ),
        (
            "post",
            f"/api/v1/claims/{claim.id}/transitions",
            {"new_status": "closed"},
        ),
        (
            "post",
            f"/api/v1/claims/{claim.id}/reimbursements",
            {"amount": "100", "payment_date": "2026-01-02"},
        ),
    ]
    for method, path, payload in denied_requests:
        response = getattr(unauthenticated_api_client, method)(path, json=payload)
        assert response.status_code == 403
