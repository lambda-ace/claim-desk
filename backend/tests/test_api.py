import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, select

from app.models import Claim, ClaimStatus, ClaimStatusHistory


def create_policyholder(
    client: TestClient,
    full_name: str,
) -> dict[str, object]:
    response = client.post(
        "/api/v1/policyholders",
        json={"full_name": full_name},
    )
    assert response.status_code == 201
    return response.json()


def create_policy(
    client: TestClient,
    policyholder_id: int,
    policy_number: str,
) -> dict[str, object]:
    response = client.post(
        "/api/v1/policies",
        json={
            "policyholder_id": policyholder_id,
            "policy_number": policy_number,
            "policy_type": "home",
            "coverage_limit": "100000.00",
        },
    )
    assert response.status_code == 201
    return response.json()


def create_claim(
    client: TestClient,
    policy_id: int,
    claim_number: str,
) -> dict[str, object]:
    response = client.post(
        "/api/v1/claims",
        json={
            "policy_id": policy_id,
            "claim_number": claim_number,
            "incident_date": "2025-06-15",
            "claimed_amount": "1250.00",
        },
    )
    assert response.status_code == 201
    return response.json()


def test_policyholder_create_get_and_not_found(
    api_client: TestClient,
) -> None:
    created = create_policyholder(api_client, "Taylor Example")

    assert created["full_name"] == "Taylor Example"
    assert created["email"] is None
    assert created["phone"] is None

    response = api_client.get(f"/api/v1/policyholders/{created['id']}")
    assert response.status_code == 200
    assert response.json() == created

    missing = api_client.get("/api/v1/policyholders/999")
    assert missing.status_code == 404


def test_policyholder_list_is_paginated_and_deterministic(
    api_client: TestClient,
) -> None:
    first = create_policyholder(api_client, "First Example")
    second = create_policyholder(api_client, "Second Example")
    create_policyholder(api_client, "Third Example")

    response = api_client.get(
        "/api/v1/policyholders",
        params={"offset": 1, "limit": 1},
    )

    assert response.status_code == 200
    assert response.json() == {
        "items": [second],
        "total": 3,
        "offset": 1,
        "limit": 1,
    }
    assert response.json()["items"][0]["id"] == second["id"]
    assert first["id"] < second["id"]


@pytest.mark.parametrize(
    "params",
    [
        {"offset": -1, "limit": 20},
        {"offset": 0, "limit": 0},
        {"offset": 0, "limit": 101},
    ],
)
def test_policyholder_pagination_boundaries(
    api_client: TestClient,
    params: dict[str, int],
) -> None:
    response = api_client.get(
        "/api/v1/policyholders",
        params=params,
    )
    assert response.status_code == 422


@pytest.mark.parametrize(
    "payload",
    [
        {"full_name": "   "},
        {"full_name": "A" * 201},
        {"full_name": "Valid Example", "unexpected": "value"},
    ],
)
def test_policyholder_rejects_invalid_input(
    api_client: TestClient,
    payload: dict[str, str],
) -> None:
    response = api_client.post(
        "/api/v1/policyholders",
        json=payload,
    )
    assert response.status_code == 422


def test_policy_create_get_list_and_filter(
    api_client: TestClient,
) -> None:
    first_holder = create_policyholder(api_client, "First Holder")
    second_holder = create_policyholder(api_client, "Second Holder")
    first = create_policy(
        api_client,
        int(first_holder["id"]),
        "POL-100",
    )
    second = create_policy(
        api_client,
        int(second_holder["id"]),
        "POL-200",
    )

    response = api_client.get(f"/api/v1/policies/{first['id']}")
    assert response.status_code == 200
    assert response.json() == first

    response = api_client.get(
        "/api/v1/policies",
        params={"policyholder_id": first_holder["id"]},
    )
    assert response.status_code == 200
    assert response.json()["items"] == [first]
    assert response.json()["total"] == 1

    response = api_client.get("/api/v1/policies")
    assert response.status_code == 200
    assert response.json()["items"] == [first, second]
    assert response.json()["total"] == 2


def test_policy_rejects_missing_holder_and_duplicate_number(
    api_client: TestClient,
) -> None:
    missing = api_client.post(
        "/api/v1/policies",
        json={
            "policyholder_id": 999,
            "policy_number": "POL-999",
            "policy_type": "home",
            "coverage_limit": "100000.00",
        },
    )
    assert missing.status_code == 404

    holder = create_policyholder(api_client, "Duplicate Holder")
    create_policy(api_client, int(holder["id"]), "POL-DUPLICATE")
    duplicate = api_client.post(
        "/api/v1/policies",
        json={
            "policyholder_id": holder["id"],
            "policy_number": "POL-DUPLICATE",
            "policy_type": "auto",
            "coverage_limit": "50000.00",
        },
    )
    assert duplicate.status_code == 409


def test_policy_not_found(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/policies/999")
    assert response.status_code == 404


def test_claim_create_defaults_to_submitted_and_get(
    api_client: TestClient,
) -> None:
    holder = create_policyholder(api_client, "Claim Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-CLAIM")
    claim = create_claim(api_client, int(policy["id"]), "CLM-100")

    assert claim["status"] == "submitted"
    assert claim["allowed_next_statuses"] == ["under_review"]

    response = api_client.get(f"/api/v1/claims/{claim['id']}")
    assert response.status_code == 200
    assert response.json() == claim

    history = api_client.get(f"/api/v1/claims/{claim['id']}/history")
    assert history.status_code == 200
    assert history.json()["total"] == 1
    assert history.json()["items"] == [
        {
            "previous_status": None,
            "new_status": "submitted",
            "approved_amount": None,
            "changed_at": claim["created_at"],
        }
    ]


def test_claim_list_filters_by_policy_and_status(
    api_client: TestClient,
    session: Session,
) -> None:
    holder = create_policyholder(api_client, "List Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-LIST")
    other_policy = create_policy(
        api_client,
        int(holder["id"]),
        "POL-LIST-OTHER",
    )
    first = create_claim(api_client, int(policy["id"]), "CLM-LIST-1")
    second = create_claim(api_client, int(policy["id"]), "CLM-LIST-2")
    create_claim(
        api_client,
        int(other_policy["id"]),
        "CLM-LIST-OTHER",
    )

    persisted = session.exec(
        select(Claim).where(Claim.claim_number == "CLM-LIST-2")
    ).one()
    persisted.status = ClaimStatus.UNDER_REVIEW
    session.add(persisted)
    session.commit()

    response = api_client.get(
        "/api/v1/claims",
        params={"policy_id": policy["id"]},
    )
    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == [
        first["id"],
        second["id"],
    ]
    assert response.json()["total"] == 2

    response = api_client.get(
        "/api/v1/claims",
        params={"status": "under_review"},
    )
    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == [second["id"]]
    assert response.json()["total"] == 1


def test_claim_rejects_missing_policy_duplicate_and_status_choice(
    api_client: TestClient,
) -> None:
    missing = api_client.post(
        "/api/v1/claims",
        json={
            "policy_id": 999,
            "claim_number": "CLM-999",
            "incident_date": "2025-06-15",
            "claimed_amount": "100.00",
        },
    )
    assert missing.status_code == 404

    holder = create_policyholder(api_client, "Claim Error Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-ERROR")
    create_claim(api_client, int(policy["id"]), "CLM-DUPLICATE")
    duplicate = api_client.post(
        "/api/v1/claims",
        json={
            "policy_id": policy["id"],
            "claim_number": "CLM-DUPLICATE",
            "incident_date": "2025-06-16",
            "claimed_amount": "200.00",
        },
    )
    assert duplicate.status_code == 409

    status_choice = api_client.post(
        "/api/v1/claims",
        json={
            "policy_id": policy["id"],
            "claim_number": "CLM-STATUS",
            "incident_date": "2025-06-16",
            "claimed_amount": "200.00",
            "status": "approved",
        },
    )
    assert status_choice.status_code == 422


def test_claim_patch_updates_permitted_fields(
    api_client: TestClient,
) -> None:
    holder = create_policyholder(api_client, "Patch Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-PATCH")
    claim = create_claim(api_client, int(policy["id"]), "CLM-PATCH")

    response = api_client.patch(
        f"/api/v1/claims/{claim['id']}",
        json={
            "incident_date": "2025-07-01",
            "claimed_amount": "1500.25",
        },
    )

    assert response.status_code == 200
    updated = response.json()
    assert updated["incident_date"] == "2025-07-01"
    assert updated["claimed_amount"] == "1500.25"
    assert updated["updated_at"] != claim["updated_at"]


def test_claim_patch_rejects_empty_and_immutable_fields(
    api_client: TestClient,
) -> None:
    holder = create_policyholder(api_client, "Immutable Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-IMMUTABLE")
    claim = create_claim(
        api_client,
        int(policy["id"]),
        "CLM-IMMUTABLE",
    )
    url = f"/api/v1/claims/{claim['id']}"

    assert api_client.patch(url, json={}).status_code == 422

    for field, value in [
        ("claim_number", "CLM-CHANGED"),
        ("policy_id", 999),
        ("status", "approved"),
        ("created_at", "2025-01-01T00:00:00Z"),
        ("updated_at", "2025-01-01T00:00:00Z"),
    ]:
        response = api_client.patch(url, json={field: value})
        assert response.status_code == 422


def test_claim_patch_not_found(api_client: TestClient) -> None:
    response = api_client.patch(
        "/api/v1/claims/999",
        json={"claimed_amount": "100.00"},
    )
    assert response.status_code == 404


def test_claim_transition_updates_status_and_history(
    api_client: TestClient,
) -> None:
    holder = create_policyholder(api_client, "Transition Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-TRANSITION")
    claim = create_claim(api_client, int(policy["id"]), "CLM-TRANSITION")

    response = api_client.post(
        f"/api/v1/claims/{claim['id']}/transitions",
        json={"new_status": "under_review"},
    )
    assert response.status_code == 200
    transitioned = response.json()
    assert transitioned["status"] == "under_review"
    assert transitioned["allowed_next_statuses"] == [
        "approved",
        "rejected",
    ]
    assert transitioned["updated_at"] != claim["updated_at"]

    history = api_client.get(f"/api/v1/claims/{claim['id']}/history")
    assert history.status_code == 200
    assert history.json()["total"] == 2
    assert history.json()["items"][0] == {
        "previous_status": None,
        "new_status": "submitted",
        "approved_amount": None,
        "changed_at": claim["created_at"],
    }
    assert history.json()["items"][1]["previous_status"] == "submitted"
    assert history.json()["items"][1]["new_status"] == "under_review"

    repeated = api_client.post(
        f"/api/v1/claims/{claim['id']}/transitions",
        json={"new_status": "under_review"},
    )
    assert repeated.status_code == 409
    history = api_client.get(f"/api/v1/claims/{claim['id']}/history")
    assert history.json()["total"] == 2


def test_claim_transition_rejects_invalid_and_forbidden_values(
    api_client: TestClient,
) -> None:
    holder = create_policyholder(api_client, "Transition Error Holder")
    policy = create_policy(
        api_client,
        int(holder["id"]),
        "POL-TRANSITION-ERROR",
    )
    claim = create_claim(
        api_client,
        int(policy["id"]),
        "CLM-TRANSITION-ERROR",
    )
    url = f"/api/v1/claims/{claim['id']}/transitions"

    assert api_client.post(url, json={"new_status": "unknown"}).status_code == 422
    assert api_client.post(url, json={"new_status": "submitted"}).status_code == 409
    assert api_client.post(url, json={"new_status": "approved"}).status_code == 422

    history = api_client.get(f"/api/v1/claims/{claim['id']}/history")
    assert history.json()["total"] == 1

    missing = api_client.post(
        "/api/v1/claims/999/transitions",
        json={"new_status": "under_review"},
    )
    assert missing.status_code == 404


def test_claim_history_pagination_is_chronological(
    api_client: TestClient,
) -> None:
    holder = create_policyholder(api_client, "History Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-HISTORY")
    claim = create_claim(api_client, int(policy["id"]), "CLM-HISTORY")
    url = f"/api/v1/claims/{claim['id']}"

    for new_status in ["under_review", "approved"]:
        payload = {"new_status": new_status}
        if new_status == "approved":
            payload["approved_amount"] = "1250.00"
        response = api_client.post(
            f"{url}/transitions",
            json=payload,
        )
        assert response.status_code == 200

    payment = api_client.post(
        f"{url}/reimbursements",
        json={
            "amount": "1250.00",
            "payment_date": "2025-07-01",
        },
    )
    assert payment.status_code == 201
    assert (
        api_client.post(
            f"{url}/transitions",
            json={"new_status": "closed"},
        ).status_code
        == 200
    )

    response = api_client.get(
        f"{url}/history",
        params={"offset": 1, "limit": 2},
    )
    assert response.status_code == 200
    page = response.json()
    assert page["total"] == 4
    assert page["offset"] == 1
    assert page["limit"] == 2
    assert [item["new_status"] for item in page["items"]] == [
        "under_review",
        "approved",
    ]


def test_claim_transition_rejected_path_is_terminal(
    api_client: TestClient,
) -> None:
    holder = create_policyholder(api_client, "Rejected Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-REJECTED")
    claim = create_claim(api_client, int(policy["id"]), "CLM-REJECTED")
    url = f"/api/v1/claims/{claim['id']}/transitions"

    for new_status in ["under_review", "rejected", "closed"]:
        response = api_client.post(url, json={"new_status": new_status})
        assert response.status_code == 200

    closed = api_client.get(f"/api/v1/claims/{claim['id']}")
    assert closed.json()["status"] == "closed"
    assert closed.json()["allowed_next_statuses"] == []
    assert api_client.post(url, json={"new_status": "under_review"}).status_code == 409


def test_old_claim_transition_records_actual_previous_status(
    api_client: TestClient,
    session: Session,
) -> None:
    holder = create_policyholder(api_client, "Older Claim Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-OLDER")
    claim = create_claim(api_client, int(policy["id"]), "CLM-OLDER")

    persisted_history = session.exec(
        select(ClaimStatusHistory).where(ClaimStatusHistory.claim_id == claim["id"])
    ).all()
    for history in persisted_history:
        session.delete(history)
    session.commit()

    response = api_client.post(
        f"/api/v1/claims/{claim['id']}/transitions",
        json={"new_status": "under_review"},
    )
    assert response.status_code == 200

    history = api_client.get(f"/api/v1/claims/{claim['id']}/history")
    assert history.json()["items"] == [
        {
            "previous_status": "submitted",
            "new_status": "under_review",
            "approved_amount": None,
            "changed_at": response.json()["updated_at"],
        }
    ]


@pytest.mark.parametrize("amount", ["0", "-1", "0.001"])
def test_claim_rejects_invalid_monetary_values(
    api_client: TestClient,
    amount: str,
) -> None:
    holder = create_policyholder(api_client, "Money Holder")
    policy = create_policy(api_client, int(holder["id"]), "POL-MONEY")
    response = api_client.post(
        "/api/v1/claims",
        json={
            "policy_id": policy["id"],
            "claim_number": f"CLM-MONEY-{amount}",
            "incident_date": "2025-06-15",
            "claimed_amount": amount,
        },
    )
    assert response.status_code == 422


def test_claim_not_found(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/claims/999")
    assert response.status_code == 404


def test_invalid_claim_status_filter(api_client: TestClient) -> None:
    response = api_client.get(
        "/api/v1/claims",
        params={"status": "not_a_status"},
    )
    assert response.status_code == 422
