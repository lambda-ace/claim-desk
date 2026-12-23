import argparse
import secrets
import sys
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from getpass import getpass
from pathlib import Path

from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import Session, select

BACKEND_DIRECTORY = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIRECTORY))

from app.database import (
    create_database_engine,
    normalize_database_url,
    resolve_database_url,
)
from app.demo import DEMO_USER_EMAIL, DEMO_USER_FULL_NAME
from app.models import (
    Claim,
    ClaimStatus,
    ClaimStatusHistory,
    InsurancePolicy,
    Policyholder,
    Reimbursement,
    User,
    UserRole,
)
from app.security import hash_password

EXPECTED_ALEMBIC_HEAD = "m008_claim_status_enum"

HOLDER_SPECS = [
    ("Alex Morgan", "alex.morgan@example.test"),
    ("Jamie Rivera", "jamie.rivera@example.test"),
    ("Taylor Chen", "taylor.chen@example.test"),
]

POLICY_SPECS = [
    ("POL-DEMO-AUTO-001", "alex.morgan@example.test", "auto", "35000"),
    ("POL-DEMO-HOME-001", "jamie.rivera@example.test", "home", "250000"),
    ("POL-DEMO-TRAVEL-001", "taylor.chen@example.test", "travel", "10000"),
]

CLAIM_SPECS = [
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

HISTORY_SPECS = {
    "CLM-DEMO-100": [ClaimStatus.SUBMITTED],
    "CLM-DEMO-101": [ClaimStatus.SUBMITTED, ClaimStatus.UNDER_REVIEW],
    "CLM-DEMO-102": [
        ClaimStatus.SUBMITTED,
        ClaimStatus.UNDER_REVIEW,
        ClaimStatus.APPROVED,
    ],
    "CLM-DEMO-103": [
        ClaimStatus.SUBMITTED,
        ClaimStatus.UNDER_REVIEW,
        ClaimStatus.APPROVED,
    ],
    "CLM-DEMO-104": [
        ClaimStatus.SUBMITTED,
        ClaimStatus.UNDER_REVIEW,
        ClaimStatus.APPROVED,
        ClaimStatus.CLOSED,
    ],
    "CLM-DEMO-105": [
        ClaimStatus.SUBMITTED,
        ClaimStatus.UNDER_REVIEW,
        ClaimStatus.REJECTED,
        ClaimStatus.CLOSED,
    ],
}

REIMBURSEMENT_SPECS = [
    ("CLM-DEMO-103", "5000", "DEMO-PAY-103-01"),
    ("CLM-DEMO-103", "5000", "DEMO-PAY-103-02"),
    ("CLM-DEMO-104", "2400", "DEMO-PAY-104-01"),
]


@dataclass
class SeedSummary:
    demo_user_inserted: bool = False
    holders_inserted: int = 0
    holders_existing: int = 0
    policies_inserted: int = 0
    policies_existing: int = 0
    claims_inserted: int = 0
    claims_existing: int = 0
    histories_inserted: int = 0
    histories_existing: int = 0
    reimbursements_inserted: int = 0
    reimbursements_existing: int = 0

    def print(self) -> None:
        print(
            "Demo user: "
            f"{'inserted' if self.demo_user_inserted else 'already-existing'}"
        )
        print(
            "Policyholders: "
            f"inserted={self.holders_inserted}, "
            f"already-existing={self.holders_existing}"
        )
        print(
            "Policies: "
            f"inserted={self.policies_inserted}, "
            f"already-existing={self.policies_existing}"
        )
        print(
            "Claims: "
            f"inserted={self.claims_inserted}, "
            f"already-existing={self.claims_existing}"
        )
        print(
            "Status histories: "
            f"inserted={self.histories_inserted}, "
            f"already-existing={self.histories_existing}"
        )
        print(
            "Reimbursements: "
            f"inserted={self.reimbursements_inserted}, "
            f"already-existing={self.reimbursements_existing}"
        )


def _verify_remote_schema(engine: Engine) -> None:
    try:
        with engine.connect() as connection:
            connection.exec_driver_sql("SELECT 1")
            version = connection.exec_driver_sql(
                "SELECT version_num FROM alembic_version",
            ).scalar_one()
    except SQLAlchemyError as error:
        raise RuntimeError(
            "Unable to verify the remote PostgreSQL schema.",
        ) from error
    if version != EXPECTED_ALEMBIC_HEAD:
        raise RuntimeError(
            "Remote database schema does not match the expected Alembic head.",
        )


def _ensure_demo_user(session: Session, summary: SeedSummary) -> None:
    demo_user = session.exec(
        select(User).where(User.email == DEMO_USER_EMAIL),
    ).first()
    if demo_user is not None:
        if (
            demo_user.full_name != DEMO_USER_FULL_NAME
            or demo_user.role != UserRole.READ_ONLY
            or not demo_user.is_active
            or demo_user.must_change_password
        ):
            raise RuntimeError(
                "The reserved demo account conflicts with expected properties."
            )
        return

    unusable_password = secrets.token_urlsafe(64)
    demo_user = User(
        email=DEMO_USER_EMAIL,
        full_name=DEMO_USER_FULL_NAME,
        password_hash=hash_password(unusable_password),
        role=UserRole.READ_ONLY,
        is_active=True,
        must_change_password=False,
    )
    session.add(demo_user)
    session.flush()
    summary.demo_user_inserted = True


def _validate_unrelated_records(session: Session) -> None:
    demo_holder_emails = {email for _, email in HOLDER_SPECS}
    demo_policy_numbers = {number for number, _, _, _ in POLICY_SPECS}
    demo_claim_numbers = {number for number, *_ in CLAIM_SPECS}

    holders = session.exec(select(Policyholder)).all()
    for holder in holders:
        if holder.email not in demo_holder_emails:
            raise RuntimeError("Unrelated policyholders were found.")

    policies = session.exec(select(InsurancePolicy)).all()
    for policy in policies:
        if policy.policy_number not in demo_policy_numbers:
            raise RuntimeError("Unrelated policies were found.")

    claims = session.exec(select(Claim)).all()
    for claim in claims:
        if claim.claim_number not in demo_claim_numbers:
            raise RuntimeError("Unrelated claims were found.")


def _validate_holder(holder: Policyholder, full_name: str) -> None:
    if holder.full_name != full_name:
        raise RuntimeError(
            "An existing demo policyholder conflicts with expected data."
        )


def _validate_policy(
    policy: InsurancePolicy,
    holder_id: int,
    kind: str,
    limit_value: str,
) -> None:
    if (
        policy.policyholder_id != holder_id
        or policy.policy_type != kind
        or policy.coverage_limit != Decimal(limit_value)
    ):
        raise RuntimeError("An existing demo policy conflicts with expected data.")


def _validate_claim(
    claim: Claim,
    policy_id: int,
    incident: str,
    amount: str,
    approved: str | None,
    status: ClaimStatus,
) -> None:
    expected_approved = Decimal(approved) if approved is not None else None
    if (
        claim.policy_id != policy_id
        or claim.incident_date != date.fromisoformat(incident)
        or claim.claimed_amount != Decimal(amount)
        or claim.approved_amount != expected_approved
        or claim.status != status
    ):
        raise RuntimeError("An existing demo claim conflicts with expected data.")


def _ensure_history(
    session: Session,
    claim: Claim,
    summary: SeedSummary,
) -> None:
    existing = session.exec(
        select(ClaimStatusHistory)
        .where(ClaimStatusHistory.claim_id == claim.id)
        .order_by(ClaimStatusHistory.id),
    ).all()
    expected = HISTORY_SPECS[claim.claim_number]
    if existing:
        if len(existing) != len(expected):
            raise RuntimeError("An existing demo status history conflicts.")
        previous_status = None
        for item, status in zip(existing, expected, strict=True):
            expected_approved = (
                claim.approved_amount if status == expected[-1] else None
            )
            if (
                item.previous_status != previous_status
                or item.new_status != status
                or item.approved_amount != expected_approved
            ):
                raise RuntimeError("An existing demo status history conflicts.")
            previous_status = status
        summary.histories_existing += 1
        return

    changed_at = datetime(2026, 8, 1, tzinfo=UTC)
    previous_status = None
    for status in expected:
        session.add(
            ClaimStatusHistory(
                claim_id=claim.id,
                previous_status=previous_status,
                new_status=status,
                approved_amount=(
                    claim.approved_amount if status == expected[-1] else None
                ),
                changed_at=changed_at,
            ),
        )
        previous_status = status
        changed_at += timedelta(days=1)
    summary.histories_inserted += 1


def _ensure_reimbursements(
    session: Session,
    claim: Claim,
) -> None:
    expected = {
        reference: Decimal(amount)
        for claim_number, amount, reference in REIMBURSEMENT_SPECS
        if claim_number == claim.claim_number
    }
    existing = session.exec(
        select(Reimbursement).where(Reimbursement.claim_id == claim.id),
    ).all()
    existing_by_reference = {
        reimbursement.payment_reference: reimbursement for reimbursement in existing
    }
    if set(existing_by_reference) != set(expected):
        raise RuntimeError("An existing demo reimbursement conflicts.")

    for reference, amount in expected.items():
        reimbursement = existing_by_reference[reference]
        if reimbursement.amount != amount or reimbursement.payment_date != date(
            2026, 8, 20
        ):
            raise RuntimeError("An existing demo reimbursement conflicts.")


def seed_demo_data(database_url: str | None = None) -> SeedSummary:
    resolved_url = database_url or resolve_database_url()
    engine = create_database_engine(resolved_url)
    summary = SeedSummary()
    try:
        with Session(engine) as session:
            _validate_unrelated_records(session)
            _ensure_demo_user(session, summary)

            holder_records: dict[str, Policyholder] = {}
            for full_name, email in HOLDER_SPECS:
                holder = session.exec(
                    select(Policyholder).where(Policyholder.email == email),
                ).first()
                if holder is None:
                    holder = Policyholder(full_name=full_name, email=email)
                    session.add(holder)
                    session.flush()
                    summary.holders_inserted += 1
                else:
                    _validate_holder(holder, full_name)
                    summary.holders_existing += 1
                holder_records[email] = holder

            policy_records: dict[str, InsurancePolicy] = {}
            for number, holder_email, kind, limit_value in POLICY_SPECS:
                holder = holder_records[holder_email]
                policy = session.exec(
                    select(InsurancePolicy).where(
                        InsurancePolicy.policy_number == number,
                    ),
                ).first()
                if policy is None:
                    policy = InsurancePolicy(
                        policyholder_id=holder.id,
                        policy_number=number,
                        policy_type=kind,
                        coverage_limit=Decimal(limit_value),
                    )
                    session.add(policy)
                    session.flush()
                    summary.policies_inserted += 1
                else:
                    _validate_policy(policy, holder.id, kind, limit_value)
                    summary.policies_existing += 1
                policy_records[number] = policy

            claims: dict[str, Claim] = {}
            for (
                number,
                policy_number,
                incident,
                amount,
                approved,
                status,
            ) in CLAIM_SPECS:
                claim = session.exec(
                    select(Claim).where(Claim.claim_number == number),
                ).first()
                policy = policy_records[policy_number]
                if claim is None:
                    claim = Claim(
                        policy_id=policy.id,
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
                    summary.claims_inserted += 1
                else:
                    _validate_claim(
                        claim,
                        policy.id,
                        incident,
                        amount,
                        approved,
                        status,
                    )
                    summary.claims_existing += 1
                claims[number] = claim

            for claim in claims.values():
                _ensure_history(session, claim, summary)

            for claim_number, amount, reference in REIMBURSEMENT_SPECS:
                claim = claims[claim_number]
                existing = session.exec(
                    select(Reimbursement).where(
                        Reimbursement.claim_id == claim.id,
                        Reimbursement.payment_reference == reference,
                    ),
                ).first()
                if existing is None:
                    session.add(
                        Reimbursement(
                            claim_id=claim.id,
                            amount=Decimal(amount),
                            payment_date=date(2026, 8, 20),
                            payment_reference=reference,
                        ),
                    )
                    summary.reimbursements_inserted += 1
                else:
                    if existing.amount != Decimal(
                        amount
                    ) or existing.payment_date != date(2026, 8, 20):
                        raise RuntimeError(
                            "An existing demo reimbursement conflicts.",
                        )
                    summary.reimbursements_existing += 1

            for claim in claims.values():
                _ensure_reimbursements(session, claim)

            session.commit()
        return summary
    finally:
        engine.dispose()


def _prompt_remote_database_url() -> str:
    database_url = getpass("Neon pooled DATABASE_URL: ").strip()
    if not database_url:
        raise ValueError("A Neon pooled DATABASE_URL is required.")
    normalized = normalize_database_url(database_url)
    if not normalized.startswith("postgresql+psycopg://"):
        raise ValueError("The remote database URL must be PostgreSQL.")
    return normalized


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Seed fictional demo records into a migrated database",
    )
    parser.add_argument(
        "--confirm",
        action="store_true",
        help="confirm that demo data should be inserted",
    )
    parser.add_argument(
        "--remote",
        action="store_true",
        help="prompt for a hidden Neon pooled DATABASE_URL",
    )
    args = parser.parse_args()
    if not args.confirm:
        parser.error("--confirm is required")

    try:
        if args.remote:
            database_url = _prompt_remote_database_url()
            engine = create_database_engine(database_url)
            try:
                _verify_remote_schema(engine)
            finally:
                engine.dispose()
            summary = seed_demo_data(database_url)
        else:
            summary = seed_demo_data()
    except (SQLAlchemyError, RuntimeError, ValueError) as error:
        print(f"Error: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    summary.print()


if __name__ == "__main__":
    main()
