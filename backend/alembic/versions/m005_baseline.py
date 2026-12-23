"""Create the complete pre-M006 M005 schema.

Revision ID: m005_baseline
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "m005_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "policyholder",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("full_name", sa.String(length=200), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=True),
        sa.Column("phone", sa.String(length=30), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "insurancepolicy",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("policyholder_id", sa.Integer(), nullable=False),
        sa.Column("policy_number", sa.String(length=64), nullable=False),
        sa.Column("policy_type", sa.String(length=50), nullable=False),
        sa.Column("coverage_limit", sa.Numeric(12, 2), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "coverage_limit > 0",
            name="ck_insurancepolicy_coverage_limit_positive",
        ),
        sa.ForeignKeyConstraint(
            ["policyholder_id"],
            ["policyholder.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_insurancepolicy_policyholder_id",
        "insurancepolicy",
        ["policyholder_id"],
    )
    op.create_index(
        "ix_insurancepolicy_policy_number",
        "insurancepolicy",
        ["policy_number"],
        unique=True,
    )

    op.create_table(
        "claim",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("policy_id", sa.Integer(), nullable=False),
        sa.Column("claim_number", sa.String(length=64), nullable=False),
        sa.Column("incident_date", sa.Date(), nullable=False),
        sa.Column("claimed_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("status", sa.String(length=12), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "claimed_amount > 0",
            name="ck_claim_claimed_amount_positive",
        ),
        sa.ForeignKeyConstraint(
            ["policy_id"],
            ["insurancepolicy.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_claim_policy_id", "claim", ["policy_id"])
    op.create_index(
        "ix_claim_claim_number",
        "claim",
        ["claim_number"],
        unique=True,
    )

    op.create_table(
        "claimstatushistory",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("claim_id", sa.Integer(), nullable=False),
        sa.Column("previous_status", sa.String(length=12), nullable=True),
        sa.Column("new_status", sa.String(length=12), nullable=False),
        sa.Column("changed_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["claim_id"],
            ["claim.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_claimstatushistory_claim_id",
        "claimstatushistory",
        ["claim_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_claimstatushistory_claim_id",
        table_name="claimstatushistory",
    )
    op.drop_table("claimstatushistory")
    op.drop_index("ix_claim_claim_number", table_name="claim")
    op.drop_index("ix_claim_policy_id", table_name="claim")
    op.drop_table("claim")
    op.drop_index(
        "ix_insurancepolicy_policy_number",
        table_name="insurancepolicy",
    )
    op.drop_index(
        "ix_insurancepolicy_policyholder_id",
        table_name="insurancepolicy",
    )
    op.drop_table("insurancepolicy")
    op.drop_table("policyholder")
