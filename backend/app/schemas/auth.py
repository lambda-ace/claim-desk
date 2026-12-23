from typing import Self

from app.models import UserRole
from app.security import validate_password
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def normalize_email(value: str) -> str:
    normalized = value.strip().lower()
    if not normalized or len(normalized) > 320:
        raise ValueError("email must be between 1 and 320 characters")
    if normalized.count("@") != 1:
        raise ValueError("email must contain one @")
    local, domain = normalized.split("@", 1)
    if not local or not domain or "." not in domain:
        raise ValueError("email is invalid")
    return normalized


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(max_length=320)
    password: str = Field(max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return normalize_email(value)

    @field_validator("password")
    @classmethod
    def validate_login_password(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("password must not be blank")
        return value


class AuthUserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    must_change_password: bool


class LoginResponse(BaseModel):
    user: AuthUserRead


class CsrfResponse(BaseModel):
    csrf_token: str


class DemoStatusResponse(BaseModel):
    enabled: bool


class ChangePasswordRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str | None = Field(default=None, max_length=128)
    new_password: str = Field(max_length=128)
    confirm_password: str = Field(max_length=128)

    @field_validator("current_password")
    @classmethod
    def validate_current_password(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("current_password must not be blank")
        return value

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return validate_password(value)

    @field_validator("confirm_password")
    @classmethod
    def validate_confirmation(cls, value: str) -> str:
        return validate_password(value)

    @model_validator(mode="after")
    def validate_confirmation_match(self) -> Self:
        if self.new_password != self.confirm_password:
            raise ValueError("password confirmation does not match")
        return self


class MessageResponse(BaseModel):
    detail: str
