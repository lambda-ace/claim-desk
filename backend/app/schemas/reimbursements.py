from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models import ReimbursementStatus


class ReimbursementCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    payment_date: date
    payment_reference: str | None = Field(default=None, max_length=128)

    @field_validator("payment_reference")
    @classmethod
    def normalize_payment_reference(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class ReimbursementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    claim_id: int
    claim_number: str
    amount: Decimal
    payment_date: date
    payment_reference: str | None
    created_at: datetime


class ReimbursementSummaryRead(BaseModel):
    claim_id: int
    approved_amount: Decimal | None
    total_reimbursed: Decimal
    remaining_amount: Decimal | None
    reimbursement_status: ReimbursementStatus


class ReimbursementCreateResponse(BaseModel):
    reimbursement: ReimbursementRead
    summary: ReimbursementSummaryRead


class ReimbursementAggregateSummary(BaseModel):
    total_approved_amount: Decimal
    total_reimbursed_amount: Decimal
    total_outstanding_amount: Decimal
    number_of_claims_awaiting_reimbursement: int
    number_of_partially_reimbursed_claims: int
    number_of_fully_reimbursed_claims: int
