import argparse
import sys
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import Session, select

BACKEND_DIRECTORY = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIRECTORY))

from app.database import create_database_engine, resolve_database_url
from app.models import (
    Claim,
    ClaimStatus,
    ClaimStatusHistory,
    InsurancePolicy,
    Policyholder,
    Reimbursement,
)


def seed_demo_data() -> None:
    engine = create_database_engine(resolve_database_url())
    try:
        with Session(engine) as session:
            holders = [
                ("Alex Morgan", "alex.morgan@example.test"),
                ("Jamie Rivera", "jamie.rivera@example.test"),
                ("Taylor Chen", "taylor.chen@example.test"),
            ]
            holder_records: dict[str, Policyholder] = {}
            for full_name, email in holders:
                holder = session.exec(
                    select(Policyholder).where(Policyholder.email == email)
                ).first()
                if holder is None:
                    holder = Policyholder(full_name=full_name, email=email)
                    session.add(holder)
                    session.flush()
                holder_records[email] = holder

            policy_specs = [
                (
                    "POL-DEMO-AUTO-001",
                    holder_records["alex.morgan@example.test"].id,
                    "auto",
                    "35000",
                ),
                (
                    "POL-DEMO-HOME-001",
                    holder_records["jamie.rivera@example.test"].id,
                    "home",
                    "250000",
                ),
                (
                    "POL-DEMO-TRAVEL-001",
                    holder_records["taylor.chen@example.test"].id,
                    "travel",
                    "10000",
                ),
            ]
            policy_records: dict[str, InsurancePolicy] = {}
            for number, holder_id, kind, limit_value in policy_specs:
                policy = session.exec(
                    select(InsurancePolicy).where(
                        InsurancePolicy.policy_number == number
                    )
                ).first()
                if policy is None:
                    policy = InsurancePolicy(
                        policyholder_id=holder_id,
                        policy_number=number,
                        policy_type=kind,
                        coverage_limit=Decimal(limit_value),
                    )
                    session.add(policy)
                    session.flush()
                policy_records[number] = policy

            claim_specs = [
                (
                    "CLM-DEMO-100",
                    "POL-DEMO-AUTO-001",
                    "2026-02-10",
                    "4200",
                    None,
                    ClaimStatus.SUBMITTED,
                ),
                (
                    "CLM-DEMO-101",
                    "POL-DEMO-AUTO-001",
                    "2026-03-12",
                    "2800",
                    None,
                    ClaimStatus.UNDER_REVIEW,
                ),
                (
                    "CLM-DEMO-102",
                    "POL-DEMO-HOME-001",
                    "2026-04-04",
                    "12000",
                    "9500",
                    ClaimStatus.APPROVED,
                ),
                (
                    "CLM-DEMO-103",
                    "POL-DEMO-HOME-001",
                    "2026-05-16",
                    "18500",
                    "15000",
                    ClaimStatus.APPROVED,
                ),
                (
                    "CLM-DEMO-104",
                    "POL-DEMO-TRAVEL-001",
                    "2026-06-08",
                    "2400",
                    "2400",
                    ClaimStatus.CLOSED,
                ),
                (
                    "CLM-DEMO-105",
                    "POL-DEMO-TRAVEL-001",
                    "2026-07-20",
                    "1750",
                    None,
                    ClaimStatus.CLOSED,
                ),
            ]
            claims: dict[str, Claim] = {}
            for (
                number,
                policy_number,
                incident,
                amount,
                approved,
                status,
            ) in claim_specs:
                claim = session.exec(
                    select(Claim).where(Claim.claim_number == number)
                ).first()
                if claim is None:
                    claim = Claim(
                        policy_id=policy_records[policy_number].id,
                        claim_number=number,
                        incident_date=date.fromisoformat(incident),
                        claimed_amount=Decimal(amount),
                        approved_amount=(
                            Decimal(approved) if approved is not None else None
                        ),
                        status=status,
                    )
                    session.add(claim)
                    session.flush()
                claims[number] = claim

            history_specs = [
                ("CLM-DEMO-100", [], ClaimStatus.SUBMITTED),
                ("CLM-DEMO-101", [ClaimStatus.SUBMITTED], ClaimStatus.UNDER_REVIEW),
                (
                    "CLM-DEMO-102",
                    [ClaimStatus.SUBMITTED, ClaimStatus.UNDER_REVIEW],
                    ClaimStatus.APPROVED,
                ),
                (
                    "CLM-DEMO-103",
                    [ClaimStatus.SUBMITTED, ClaimStatus.UNDER_REVIEW],
                    ClaimStatus.APPROVED,
                ),
                (
                    "CLM-DEMO-104",
                    [
                        ClaimStatus.SUBMITTED,
                        ClaimStatus.UNDER_REVIEW,
                        ClaimStatus.APPROVED,
                    ],
                    ClaimStatus.CLOSED,
                ),
                (
                    "CLM-DEMO-105",
                    [
                        ClaimStatus.SUBMITTED,
                        ClaimStatus.UNDER_REVIEW,
                        ClaimStatus.REJECTED,
                    ],
                    ClaimStatus.CLOSED,
                ),
            ]
            for claim_number, previous, current in history_specs:
                claim = claims[claim_number]
                existing = session.exec(
                    select(ClaimStatusHistory).where(
                        ClaimStatusHistory.claim_id == claim.id
                    )
                ).first()
                if existing is not None:
                    continue
                changed_at = datetime(2026, 8, 1, tzinfo=UTC)
                previous_status = None
                for status in previous:
                    session.add(
                        ClaimStatusHistory(
                            claim_id=claim.id,
                            previous_status=previous_status,
                            new_status=status,
                            changed_at=changed_at,
                        )
                    )
                    previous_status = status
                    changed_at += timedelta(days=1)
                session.add(
                    ClaimStatusHistory(
                        claim_id=claim.id,
                        previous_status=previous_status,
                        new_status=current,
                        approved_amount=claim.approved_amount,
                        changed_at=changed_at,
                    )
                )

            reimbursement_specs = [
                ("CLM-DEMO-103", "5000", "DEMO-PAY-103-01"),
                ("CLM-DEMO-103", "5000", "DEMO-PAY-103-02"),
                ("CLM-DEMO-104", "2400", "DEMO-PAY-104-01"),
            ]
            for claim_number, amount, reference in reimbursement_specs:
                claim = claims[claim_number]
                existing = session.exec(
                    select(Reimbursement).where(
                        Reimbursement.claim_id == claim.id,
                        Reimbursement.payment_reference == reference,
                    )
                ).first()
                if existing is None:
                    session.add(
                        Reimbursement(
                            claim_id=claim.id,
                            amount=Decimal(amount),
                            payment_date=date(2026, 8, 20),
                            payment_reference=reference,
                        )
                    )
            session.commit()
    finally:
        engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Seed fictional demo records into a migrated database",
    )
    parser.add_argument(
        "--confirm",
        action="store_true",
        help="confirm that demo data should be inserted",
    )
    args = parser.parse_args()
    if not args.confirm:
        parser.error("--confirm is required")
    try:
        seed_demo_data()
    except (SQLAlchemyError, RuntimeError, ValueError) as error:
        print(f"Error: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    print("Demo data seeded.")


if __name__ == "__main__":
    main()
