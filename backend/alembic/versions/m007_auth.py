"""Add users and server-side sessions.

Revision ID: m007_auth
Revises: m006_reimbursement
"""

import sqlalchemy as sa
from alembic import op

revision = "m007_auth"
down_revision = "m006_reimbursement"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    boolean_check = (
        "is_active IS TRUE OR is_active IS FALSE"
        if bind.dialect.name == "postgresql"
        else "is_active IN (0,1)"
    )
    password_change_check = (
        "must_change_password IS TRUE OR must_change_password IS FALSE"
        if bind.dialect.name == "postgresql"
        else "must_change_password IN (0,1)"
    )
    op.create_table(
        "user",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("full_name", sa.String(length=200), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=50), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("must_change_password", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "trim(email) <> '' AND email = lower(email)",
            name="ck_user_email_normalized",
        ),
        sa.CheckConstraint(
            "trim(full_name) <> ''",
            name="ck_user_full_name_not_blank",
        ),
        sa.CheckConstraint(
            "length(password_hash) > 0",
            name="ck_user_password_hash_not_blank",
        ),
        sa.CheckConstraint(
            "role IN ('admin','claims_handler','finance','read_only')",
            name="ck_user_role_valid",
        ),
        sa.CheckConstraint(
            boolean_check,
            name="ck_user_is_active_boolean",
        ),
        sa.CheckConstraint(
            password_change_check,
            name="ck_user_must_change_password_boolean",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email", name="uq_user_email"),
    )
    op.create_index("ix_user_email", "user", ["email"], unique=True)

    op.create_table(
        "user_session",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("csrf_token", sa.String(length=255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "expires_at > created_at",
            name="ck_usersession_expiration_after_creation",
        ),
        sa.CheckConstraint(
            "revoked_at IS NULL OR revoked_at >= created_at",
            name="ck_usersession_revocation_after_creation",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["user.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="uq_usersession_token_hash"),
    )
    op.create_index(
        "ix_user_session_user_id",
        "user_session",
        ["user_id"],
    )
    op.create_index(
        "ix_user_session_token_hash",
        "user_session",
        ["token_hash"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_user_session_token_hash", table_name="user_session")
    op.drop_index("ix_user_session_user_id", table_name="user_session")
    op.drop_table("user_session")
    op.drop_index("ix_user_email", table_name="user")
    op.drop_table("user")
