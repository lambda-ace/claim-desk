from datetime import timedelta

import pytest
from app.config import Settings
from app.models import User, UserRole, UserSession, utc_now
from app.security import hash_password
from fastapi.testclient import TestClient
from sqlmodel import Session, select

PASSWORD = "a-long-fictional-password"
NEW_PASSWORD = "another-long-fictional-password"


def add_user(
    session: Session,
    *,
    email: str,
    role: UserRole = UserRole.READ_ONLY,
    is_active: bool = True,
    must_change_password: bool = False,
    password: str = PASSWORD,
) -> User:
    user = User(
        email=email,
        full_name="Example User",
        password_hash=hash_password(password),
        role=role,
        is_active=is_active,
        must_change_password=must_change_password,
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user


def login(
    client: TestClient,
    email: str,
    password: str = PASSWORD,
) -> TestClient:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert response.status_code == 200
    csrf = client.get("/api/v1/auth/csrf")
    assert csrf.status_code == 200
    client.headers["X-CSRF-Token"] = csrf.json()["csrf_token"]
    return client


def test_successful_login_sets_secure_session_cookie(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, email="login@example.test")
    response = unauthenticated_api_client.post(
        "/api/v1/auth/login",
        json={"email": "LOGIN@example.test", "password": PASSWORD},
    )

    assert response.status_code == 200
    assert response.json()["user"]["email"] == "login@example.test"
    assert "password_hash" not in response.text
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie
    assert "SameSite=lax" in cookie
    assert "Secure" not in cookie
    assert "claim_desk_session=" in cookie


def test_login_errors_are_generic_and_inactive_accounts_are_rejected(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, email="valid@example.test")
    add_user(
        session,
        email="inactive@example.test",
        is_active=False,
    )

    unknown = unauthenticated_api_client.post(
        "/api/v1/auth/login",
        json={"email": "unknown@example.test", "password": PASSWORD},
    )
    wrong = unauthenticated_api_client.post(
        "/api/v1/auth/login",
        json={"email": "valid@example.test", "password": "wrong-password-value"},
    )
    inactive = unauthenticated_api_client.post(
        "/api/v1/auth/login",
        json={"email": "inactive@example.test", "password": PASSWORD},
    )

    assert unknown.status_code == 401
    assert wrong.status_code == 401
    assert unknown.json() == wrong.json()
    assert inactive.status_code == 401


def test_password_hash_is_argon2_and_not_plaintext(
    session: Session,
) -> None:
    user = add_user(session, email="hash@example.test")

    assert user.password_hash != PASSWORD
    assert user.password_hash.startswith("$argon2")


def test_session_expiration_and_revocation_are_rejected(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, email="session@example.test")
    login(unauthenticated_api_client, "session@example.test")

    user_session = session.exec(select(UserSession)).one()
    now = utc_now()
    user_session.created_at = now - timedelta(hours=9)
    user_session.expires_at = now - timedelta(hours=1)
    session.add(user_session)
    session.commit()
    assert unauthenticated_api_client.get("/api/v1/auth/me").status_code == 401

    user_session.created_at = now
    user_session.expires_at = now + timedelta(hours=1)
    user_session.revoked_at = utc_now()
    session.add(user_session)
    session.commit()
    assert unauthenticated_api_client.get("/api/v1/auth/me").status_code == 401


def test_logout_requires_csrf_and_revokes_session(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, email="logout@example.test")
    login(unauthenticated_api_client, "logout@example.test")

    del unauthenticated_api_client.headers["X-CSRF-Token"]
    missing = unauthenticated_api_client.post("/api/v1/auth/logout")
    assert missing.status_code == 403
    invalid = unauthenticated_api_client.post(
        "/api/v1/auth/logout",
        headers={"X-CSRF-Token": "invalid"},
    )
    assert invalid.status_code == 403

    unauthenticated_api_client.headers["X-CSRF-Token"] = (
        session.exec(select(UserSession)).one().csrf_token
    )
    response = unauthenticated_api_client.post("/api/v1/auth/logout")
    assert response.status_code == 200
    assert unauthenticated_api_client.get("/api/v1/auth/me").status_code == 401


def test_password_change_revokes_sessions_and_old_password_fails(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, email="change@example.test")
    login(unauthenticated_api_client, "change@example.test")

    response = unauthenticated_api_client.post(
        "/api/v1/auth/change-password",
        json={
            "current_password": PASSWORD,
            "new_password": NEW_PASSWORD,
            "confirm_password": NEW_PASSWORD,
        },
    )
    assert response.status_code == 200

    revoked = session.exec(
        select(UserSession).where(UserSession.revoked_at.is_not(None))
    ).all()
    assert len(revoked) == 1
    assert (
        unauthenticated_api_client.post(
            "/api/v1/auth/login",
            json={"email": "change@example.test", "password": PASSWORD},
        ).status_code
        == 401
    )

    new_login = unauthenticated_api_client.post(
        "/api/v1/auth/login",
        json={"email": "change@example.test", "password": NEW_PASSWORD},
    )
    assert new_login.status_code == 200


def test_mandatory_password_change_blocks_business_routes(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(
        session,
        email="forced@example.test",
        must_change_password=True,
    )
    login(unauthenticated_api_client, "forced@example.test")

    assert unauthenticated_api_client.get("/api/v1/auth/me").status_code == 200
    assert unauthenticated_api_client.get("/api/v1/auth/csrf").status_code == 200
    blocked = unauthenticated_api_client.get("/api/v1/policyholders")
    assert blocked.status_code == 403
    assert blocked.json()["detail"]["code"] == "PASSWORD_CHANGE_REQUIRED"

    response = unauthenticated_api_client.post(
        "/api/v1/auth/change-password",
        json={
            "new_password": NEW_PASSWORD,
            "confirm_password": NEW_PASSWORD,
        },
    )
    assert response.status_code == 200


def test_admin_deactivation_revokes_existing_sessions(
    api_client: TestClient,
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    created = api_client.post(
        "/api/v1/users",
        json={
            "email": "deactivate@example.test",
            "full_name": "Deactivate Example",
            "temporary_password": PASSWORD,
            "role": "read_only",
        },
    )
    assert created.status_code == 201
    login(unauthenticated_api_client, "deactivate@example.test")
    assert unauthenticated_api_client.get("/api/v1/auth/me").status_code == 200

    updated = api_client.patch(
        f"/api/v1/users/{created.json()['id']}",
        json={"is_active": False},
    )
    assert updated.status_code == 200
    assert unauthenticated_api_client.get("/api/v1/auth/me").status_code == 401

    user_sessions = session.exec(select(UserSession)).all()
    assert any(item.revoked_at is not None for item in user_sessions)


def test_login_rate_limit_and_untrusted_origin(
    unauthenticated_api_client: TestClient,
    session: Session,
) -> None:
    add_user(session, email="limited@example.test")

    for _ in range(5):
        response = unauthenticated_api_client.post(
            "/api/v1/auth/login",
            json={
                "email": "limited@example.test",
                "password": "wrong-password-value",
            },
        )
        assert response.status_code == 401

    limited = unauthenticated_api_client.post(
        "/api/v1/auth/login",
        json={
            "email": "limited@example.test",
            "password": "wrong-password-value",
        },
    )
    assert limited.status_code == 429

    origin = unauthenticated_api_client.post(
        "/api/v1/auth/login",
        headers={"Origin": "http://evil.example.test"},
        json={"email": "limited@example.test", "password": PASSWORD},
    )
    assert origin.status_code == 403
    assert origin.json()["detail"]["code"] == "ORIGIN_NOT_ALLOWED"


def test_protected_request_requires_authentication(
    unauthenticated_api_client: TestClient,
) -> None:
    response = unauthenticated_api_client.get("/api/v1/policyholders")
    assert response.status_code == 401
    assert response.json()["detail"]["code"] == "UNAUTHENTICATED"


def test_production_cookie_security_configuration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("CLAIM_DESK_ENVIRONMENT", "production")
    monkeypatch.setenv("CLAIM_DESK_COOKIE_SECURE", "true")
    monkeypatch.setenv(
        "CLAIM_DESK_TRUSTED_ORIGINS",
        "https://claimdesk.example.test",
    )
    monkeypatch.setenv(
        "CLAIM_DESK_COOKIE_NAME",
        "__Host-claim_desk_session",
    )
    settings = Settings.from_environment()
    assert settings.cookie_secure is True


def test_demo_access_configuration_defaults_to_disabled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("CLAIM_DESK_DEMO_ACCESS_ENABLED", raising=False)
    monkeypatch.delenv(
        "CLAIM_DESK_DEMO_SESSION_LIFETIME_SECONDS",
        raising=False,
    )

    settings = Settings.from_environment()

    assert settings.demo_access_enabled is False
    assert settings.demo_session_lifetime_seconds == 30 * 60
