from datetime import UTC, date, datetime
from decimal import Decimal
from enum import Enum

from sqlalchemy import CheckConstraint, Column, DateTime, Numeric, UniqueConstraint
from sqlalchemy import Enum as SqlEnum
from sqlmodel import Field, Relationship, SQLModel


def utc_now() -> datetime:
    return datetime.now(UTC)


def claim_status_values(status_enum: type[Enum]) -> list[str]:
    return [status.value for status in status_enum]


class ClaimStatus(str, Enum):
    SUBMITTED = "submitted"
    UNDER_REVIEW = "under_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    CLOSED = "closed"


class ReimbursementStatus(str, Enum):
    NOT_REIMBURSED = "not_reimbursed"
    PARTIALLY_REIMBURSED = "partially_reimbursed"
    FULLY_REIMBURSED = "fully_reimbursed"
    NOT_APPROVED = "not_approved"


CLAIM_STATUS_ENUM = SqlEnum(
    ClaimStatus,
    values_callable=claim_status_values,
)


class Policyholder(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    full_name: str = Field(min_length=1, max_length=200)
    email: str | None = Field(default=None, max_length=320)
    phone: str | None = Field(default=None, max_length=30)
    created_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    policies: list["InsurancePolicy"] = Relationship(back_populates="policyholder")


class InsurancePolicy(SQLModel, table=True):
    __table_args__ = (
        CheckConstraint(
            "coverage_limit > 0",
            name="ck_insurancepolicy_coverage_limit_positive",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    policyholder_id: int = Field(
        foreign_key="policyholder.id",
        ondelete="RESTRICT",
        index=True,
    )
    policy_number: str = Field(
        min_length=1,
        max_length=64,
        unique=True,
        index=True,
    )
    policy_type: str = Field(min_length=1, max_length=50)
    coverage_limit: Decimal = Field(
        gt=0,
        max_digits=12,
        decimal_places=2,
        sa_column=Column(Numeric(12, 2), nullable=False),
    )
    created_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    policyholder: Policyholder = Relationship(back_populates="policies")
    claims: list["Claim"] = Relationship(back_populates="policy")


class Claim(SQLModel, table=True):
    __table_args__ = (
        CheckConstraint(
            "claimed_amount > 0",
            name="ck_claim_claimed_amount_positive",
        ),
        CheckConstraint(
            "approved_amount IS NULL OR "
            "(approved_amount > 0 AND approved_amount <= claimed_amount)",
            name="ck_claim_approved_amount_valid",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    policy_id: int = Field(
        foreign_key="insurancepolicy.id",
        ondelete="RESTRICT",
        index=True,
    )
    claim_number: str = Field(
        min_length=1,
        max_length=64,
        unique=True,
        index=True,
    )
    incident_date: date
    claimed_amount: Decimal = Field(
        gt=0,
        max_digits=12,
        decimal_places=2,
        sa_column=Column(Numeric(12, 2), nullable=False),
    )
    approved_amount: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=12,
        decimal_places=2,
        sa_column=Column(Numeric(12, 2), nullable=True),
    )
    status: ClaimStatus = Field(
        default=ClaimStatus.SUBMITTED,
        sa_column=Column(CLAIM_STATUS_ENUM, nullable=False),
    )
    created_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(
            DateTime(timezone=True),
            nullable=False,
            onupdate=utc_now,
        ),
    )

    policy: InsurancePolicy = Relationship(back_populates="claims")
    status_history: list["ClaimStatusHistory"] = Relationship(back_populates="claim")
    reimbursements: list["Reimbursement"] = Relationship(back_populates="claim")


class ClaimStatusHistory(SQLModel, table=True):
    __table_args__ = (
        CheckConstraint(
            "approved_amount IS NULL OR approved_amount > 0",
            name="ck_claimstatushistory_approved_amount_positive",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    claim_id: int = Field(
        foreign_key="claim.id",
        ondelete="RESTRICT",
        index=True,
    )
    previous_status: ClaimStatus | None = Field(
        default=None,
        sa_column=Column(CLAIM_STATUS_ENUM, nullable=True),
    )
    new_status: ClaimStatus = Field(
        sa_column=Column(CLAIM_STATUS_ENUM, nullable=False),
    )
    approved_amount: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=12,
        decimal_places=2,
        sa_column=Column(Numeric(12, 2), nullable=True),
    )
    changed_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    claim: Claim = Relationship(back_populates="status_history")


class Reimbursement(SQLModel, table=True):
    __table_args__ = (
        CheckConstraint(
            "amount > 0",
            name="ck_reimbursement_amount_positive",
        ),
        CheckConstraint(
            "payment_reference IS NULL OR trim(payment_reference) <> ''",
            name="ck_reimbursement_payment_reference_not_blank",
        ),
        UniqueConstraint(
            "claim_id",
            "payment_reference",
            name="uq_reimbursement_claim_payment_reference",
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    claim_id: int = Field(
        foreign_key="claim.id",
        ondelete="RESTRICT",
        index=True,
    )
    amount: Decimal = Field(
        gt=0,
        max_digits=12,
        decimal_places=2,
        sa_column=Column(Numeric(12, 2), nullable=False),
    )
    payment_date: date = Field(nullable=False)
    payment_reference: str | None = Field(
        default=None,
        max_length=128,
        nullable=True,
    )
    created_at: datetime = Field(
        default_factory=utc_now,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    claim: Claim = Relationship(back_populates="reimbursements")


__all__ = [
    "Claim",
    "ClaimStatus",
    "ClaimStatusHistory",
    "InsurancePolicy",
    "Policyholder",
    "Reimbursement",
    "ReimbursementStatus",
]
