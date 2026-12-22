from datetime import date, datetime
from decimal import Decimal
from typing import Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.models import ClaimStatus


class ClaimCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    policy_id: int = Field(gt=0)
    claim_number: str = Field(min_length=1, max_length=64)
    incident_date: date
    claimed_amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)

    @field_validator("claim_number")
    @classmethod
    def validate_claim_number(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("claim_number must not be blank")
        return value.strip()


class ClaimPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    incident_date: date | None = None
    claimed_amount: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=12,
        decimal_places=2,
    )

    @model_validator(mode="after")
    def validate_patch(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("at least one field must be provided")
        for field_name in ("incident_date", "claimed_amount"):
            if (
                field_name in self.model_fields_set
                and getattr(self, field_name) is None
            ):
                raise ValueError(f"{field_name} must not be null")
        return self


class ClaimRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    policy_id: int
    claim_number: str
    incident_date: date
    claimed_amount: Decimal
    approved_amount: Decimal | None
    status: ClaimStatus
    created_at: datetime
    updated_at: datetime
    allowed_next_statuses: list[ClaimStatus] = Field(default_factory=list)


class ClaimTransition(BaseModel):
    model_config = ConfigDict(extra="forbid")

    new_status: ClaimStatus
    approved_amount: Decimal | None = Field(
        default=None,
        gt=0,
        max_digits=12,
        decimal_places=2,
    )

    @model_validator(mode="after")
    def validate_approval_amount(self) -> Self:
        if self.new_status == ClaimStatus.APPROVED:
            if self.approved_amount is None:
                raise ValueError("approved_amount is required when approving")
        elif "approved_amount" in self.model_fields_set:
            raise ValueError("approved_amount is accepted only when approving")
        return self


class ClaimStatusHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    previous_status: ClaimStatus | None
    new_status: ClaimStatus
    approved_amount: Decimal | None
    changed_at: datetime
