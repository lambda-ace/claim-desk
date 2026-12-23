"""Add approved amounts and reimbursement ledger.

Revision ID: m006_reimbursement
Revises: m005_baseline
"""

import sqlalchemy as sa
from alembic import op

revision = "m006_reimbursement"
down_revision = "m005_baseline"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("claim") as batch_op:
        batch_op.add_column(
            sa.Column("approved_amount", sa.Numeric(12, 2), nullable=True)
        )
        batch_op.create_check_constraint(
            "ck_claim_approved_amount_valid",
            "approved_amount IS NULL OR "
            "(approved_amount > 0 AND approved_amount <= claimed_amount)",
        )

    with op.batch_alter_table("claimstatushistory") as batch_op:
        batch_op.add_column(
            sa.Column("approved_amount", sa.Numeric(12, 2), nullable=True)
        )
        batch_op.create_check_constraint(
            "ck_claimstatushistory_approved_amount_positive",
            "approved_amount IS NULL OR approved_amount > 0",
        )

    op.create_table(
        "reimbursement",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("claim_id", sa.Integer(), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("payment_date", sa.Date(), nullable=False),
        sa.Column("payment_reference", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "amount > 0",
            name="ck_reimbursement_amount_positive",
        ),
        sa.CheckConstraint(
            "payment_reference IS NULL OR trim(payment_reference) <> ''",
            name="ck_reimbursement_payment_reference_not_blank",
        ),
        sa.ForeignKeyConstraint(
            ["claim_id"],
            ["claim.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "claim_id",
            "payment_reference",
            name="uq_reimbursement_claim_payment_reference",
        ),
    )
    op.create_index(
        "ix_reimbursement_claim_id",
        "reimbursement",
        ["claim_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_reimbursement_claim_id", table_name="reimbursement")
    op.drop_table("reimbursement")

    with op.batch_alter_table("claimstatushistory") as batch_op:
        batch_op.drop_constraint(
            "ck_claimstatushistory_approved_amount_positive",
            type_="check",
        )
        batch_op.drop_column("approved_amount")

    with op.batch_alter_table("claim") as batch_op:
        batch_op.drop_constraint(
            "ck_claim_approved_amount_valid",
            type_="check",
        )
        batch_op.drop_column("approved_amount")
