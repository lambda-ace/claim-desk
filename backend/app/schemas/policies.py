from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class InsurancePolicyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    policyholder_id: int = Field(gt=0)
    policy_number: str = Field(min_length=1, max_length=64)
    policy_type: str = Field(min_length=1, max_length=50)
    coverage_limit: Decimal = Field(gt=0, max_digits=12, decimal_places=2)

    @field_validator("policy_number", "policy_type")
    @classmethod
    def validate_required_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("value must not be blank")
        return value.strip()


class InsurancePolicyRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    policyholder_id: int
    policy_number: str
    policy_type: str
    coverage_limit: Decimal
    created_at: datetime
