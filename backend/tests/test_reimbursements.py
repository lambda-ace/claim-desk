from concurrent.futures import ThreadPoolExecutor

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.engine import Engine
from sqlmodel import Session

from app.models import Claim, ClaimStatus
from app.schemas.reimbursements import ReimbursementCreate
from app.services.reimbursements import create_reimbursement


def create_policy_and_claim(
    client: TestClient,
    claim_number: str,
    claimed_amount: str = "1250.00",
) -> dict[str, object]:
    holder = client.post(
        "/api/v1/policyholders",
        json={"full_name": f"Holder {claim_number}"},
    )
    assert holder.status_code == 201
    policy = client.post(
        "/api/v1/policies",
        json={
            "policyholder_id": holder.json()["id"],
            "policy_number": f"POL-{claim_number}",
            "policy_type": "home",
            "coverage_limit": "100000.00",
        },
    )
    assert policy.status_code == 201
    claim = client.post(
        "/api/v1/claims",
        json={
            "policy_id": policy.json()["id"],
            "claim_number": claim_number,
            "incident_date": "2026-01-15",
            "claimed_amount": claimed_amount,
        },
    )
    assert claim.status_code == 201
    return claim.json()


def approve_claim(
    client: TestClient,
    claim_id: int,
    approved_amount: str = "1250.00",
) -> dict[str, object]:
    under_review = client.post(
        f"/api/v1/claims/{claim_id}/transitions",
        json={"new_status": "under_review"},
    )
    assert under_review.status_code == 200
    approved = client.post(
        f"/api/v1/claims/{claim_id}/transitions",
        json={
            "new_status": "approved",
            "approved_amount": approved_amount,
        },
    )
    assert approved.status_code == 200
    return approved.json()


def test_approval_amount_is_required_stored_and_immutable(
    api_client: TestClient,
) -> None:
    claim = create_policy_and_claim(api_client, "CLM-APPROVAL")
    claim_id = int(claim["id"])
    assert (
        api_client.post(
            f"/api/v1/claims/{claim_id}/transitions",
            json={"new_status": "under_review"},
        ).status_code
        == 200
    )

    missing = api_client.post(
        f"/api/v1/claims/{claim_id}/transitions",
        json={"new_status": "approved"},
    )
    assert missing.status_code == 422

    excessive = api_client.post(
        f"/api/v1/claims/{claim_id}/transitions",
        json={
            "new_status": "approved",
            "approved_amount": "1250.01",
        },
    )
    assert excessive.status_code == 409

    approved_response = api_client.post(
        f"/api/v1/claims/{claim_id}/transitions",
        json={
            "new_status": "approved",
            "approved_amount": "1250.00",
        },
    )
    assert approved_response.status_code == 200
    approved = approved_response.json()
    assert approved["approved_amount"] == "1250.00"
    assert (
        api_client.patch(
            f"/api/v1/claims/{claim_id}",
            json={"approved_amount": "100.00"},
        ).status_code
        == 422
    )

    history = api_client.get(f"/api/v1/claims/{claim_id}/history").json()
    assert history["items"][-1]["approved_amount"] == "1250.00"


def test_partial_reimbursements_summary_and_pagination(
    api_client: TestClient,
) -> None:
    claim = create_policy_and_claim(api_client, "CLM-PAYMENTS")
    claim_id = int(claim["id"])
    approve_claim(api_client, claim_id)

    first = api_client.post(
        f"/api/v1/claims/{claim_id}/reimbursements",
        json={
            "amount": "500.00",
            "payment_date": "2026-02-01",
            "payment_reference": "PAY-001",
        },
    )
    assert first.status_code == 201
    assert first.json()["summary"]["remaining_amount"] == "750.00"
    assert first.json()["summary"]["reimbursement_status"] == ("partially_reimbursed")

    second = api_client.post(
        f"/api/v1/claims/{claim_id}/reimbursements",
        json={
            "amount": "750.00",
            "payment_date": "2026-02-02",
            "payment_reference": "PAY-002",
        },
    )
    assert second.status_code == 201
    summary = second.json()["summary"]
    assert summary["total_reimbursed"] == "1250.00"
    assert summary["remaining_amount"] == "0.00"
    assert summary["reimbursement_status"] == "fully_reimbursed"

    page = api_client.get(
        f"/api/v1/claims/{claim_id}/reimbursements",
        params={"offset": 0, "limit": 1},
    )
    assert page.status_code == 200
    assert page.json()["total"] == 2
    assert page.json()["items"][0]["payment_reference"] == "PAY-001"

    duplicate = api_client.post(
        f"/api/v1/claims/{claim_id}/reimbursements",
        json={
            "amount": "1.00",
            "payment_date": "2026-02-03",
            "payment_reference": "PAY-001",
        },
    )
    assert duplicate.status_code == 409


def test_reimbursement_validation_and_overpayment(
    api_client: TestClient,
) -> None:
    claim = create_policy_and_claim(api_client, "CLM-VALIDATION")
    claim_id = int(claim["id"])
    approve_claim(api_client, claim_id)

    for amount in ["0", "-1", "0.001"]:
        response = api_client.post(
            f"/api/v1/claims/{claim_id}/reimbursements",
            json={"amount": amount, "payment_date": "2026-02-01"},
        )
        assert response.status_code == 422

    excessive = api_client.post(
        f"/api/v1/claims/{claim_id}/reimbursements",
        json={"amount": "1250.01", "payment_date": "2026-02-01"},
    )
    assert excessive.status_code == 409

    submitted = create_policy_and_claim(
        api_client,
        "CLM-NOT-APPROVED",
    )
    response = api_client.post(
        f"/api/v1/claims/{submitted['id']}/reimbursements",
        json={"amount": "1.00", "payment_date": "2026-02-01"},
    )
    assert response.status_code == 409


def test_missing_approved_amount_blocks_reimbursement(
    api_client: TestClient,
    session: Session,
) -> None:
    claim = create_policy_and_claim(api_client, "CLM-LEGACY")
    persisted = session.get(Claim, int(claim["id"]))
    assert persisted is not None
    persisted.status = ClaimStatus.APPROVED
    persisted.approved_amount = None
    session.add(persisted)
    session.commit()

    response = api_client.post(
        f"/api/v1/claims/{claim['id']}/reimbursements",
        json={"amount": "1.00", "payment_date": "2026-02-01"},
    )
    assert response.status_code == 409
    assert "approved amount" in response.json()["detail"].lower()


def test_closure_requires_full_reimbursement(
    api_client: TestClient,
) -> None:
    partial = create_policy_and_claim(api_client, "CLM-CLOSE-PARTIAL")
    approve_claim(api_client, int(partial["id"]))
    api_client.post(
        f"/api/v1/claims/{partial['id']}/reimbursements",
        json={"amount": "500.00", "payment_date": "2026-02-01"},
    )
    assert (
        api_client.post(
            f"/api/v1/claims/{partial['id']}/transitions",
            json={"new_status": "closed"},
        ).status_code
        == 409
    )

    full = create_policy_and_claim(api_client, "CLM-CLOSE-FULL")
    approve_claim(api_client, int(full["id"]))
    api_client.post(
        f"/api/v1/claims/{full['id']}/reimbursements",
        json={"amount": "1250.00", "payment_date": "2026-02-01"},
    )
    assert (
        api_client.post(
            f"/api/v1/claims/{full['id']}/transitions",
            json={"new_status": "closed"},
        ).status_code
        == 200
    )

    rejected = create_policy_and_claim(api_client, "CLM-CLOSE-REJECTED")
    claim_id = int(rejected["id"])
    api_client.post(
        f"/api/v1/claims/{claim_id}/transitions",
        json={"new_status": "under_review"},
    )
    api_client.post(
        f"/api/v1/claims/{claim_id}/transitions",
        json={"new_status": "rejected"},
    )
    assert (
        api_client.post(
            f"/api/v1/claims/{claim_id}/transitions",
            json={"new_status": "closed"},
        ).status_code
        == 200
    )


def test_global_summary_uses_database_totals(
    api_client: TestClient,
) -> None:
    first = create_policy_and_claim(api_client, "CLM-SUMMARY-1")
    approve_claim(api_client, int(first["id"]), "1000.00")
    api_client.post(
        f"/api/v1/claims/{first['id']}/reimbursements",
        json={"amount": "250.00", "payment_date": "2026-02-01"},
    )

    second = create_policy_and_claim(
        api_client,
        "CLM-SUMMARY-2",
        claimed_amount="2000.00",
    )
    approve_claim(api_client, int(second["id"]), "2000.00")
    api_client.post(
        f"/api/v1/claims/{second['id']}/reimbursements",
        json={"amount": "1000.00", "payment_date": "2026-02-01"},
    )

    summary = api_client.get("/api/v1/reimbursements/summary")
    assert summary.status_code == 200
    assert summary.json() == {
        "total_approved_amount": "3000.00",
        "total_reimbursed_amount": "1250.00",
        "total_outstanding_amount": "1750.00",
        "number_of_claims_awaiting_reimbursement": 0,
        "number_of_partially_reimbursed_claims": 2,
        "number_of_fully_reimbursed_claims": 0,
    }


def test_concurrent_overpayments_are_prevented(
    api_client: TestClient,
    database_engine: Engine,
) -> None:
    claim = create_policy_and_claim(api_client, "CLM-CONCURRENT")
    claim_id = int(claim["id"])
    approve_claim(api_client, claim_id)

    def submit() -> tuple[bool, int]:
        with Session(database_engine) as session:
            try:
                create_reimbursement(
                    session,
                    claim_id,
                    ReimbursementCreate(
                        amount="700.00",
                        payment_date="2026-02-01",
                    ),
                )
                return True, 201
            except HTTPException as error:
                return False, error.status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(lambda _: submit(), range(2)))

    assert sorted(result[1] for result in results) == [201, 409]
