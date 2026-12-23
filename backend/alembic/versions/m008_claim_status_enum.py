"""Align claim status columns with the SQLAlchemy enum.

Revision ID: m008_claim_status_enum
Revises: m007_auth
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "m008_claim_status_enum"
down_revision = "m007_auth"
branch_labels = None
depends_on = None

CLAIM_STATUS_ENUM = postgresql.ENUM(
    "submitted",
    "under_review",
    "approved",
    "rejected",
    "closed",
    name="claimstatus",
    create_type=False,
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    CLAIM_STATUS_ENUM.create(bind, checkfirst=True)
    op.execute(
        sa.text(
            "ALTER TABLE claim "
            "ALTER COLUMN status TYPE claimstatus "
            "USING status::claimstatus"
        )
    )
    op.execute(
        sa.text(
            "ALTER TABLE claimstatushistory "
            "ALTER COLUMN previous_status TYPE claimstatus "
            "USING previous_status::claimstatus"
        )
    )
    op.execute(
        sa.text(
            "ALTER TABLE claimstatushistory "
            "ALTER COLUMN new_status TYPE claimstatus "
            "USING new_status::claimstatus"
        )
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    op.execute(
        sa.text(
            "ALTER TABLE claim ALTER COLUMN status TYPE VARCHAR(12) USING status::text"
        )
    )
    op.execute(
        sa.text(
            "ALTER TABLE claimstatushistory "
            "ALTER COLUMN previous_status TYPE VARCHAR(12) "
            "USING previous_status::text"
        )
    )
    op.execute(
        sa.text(
            "ALTER TABLE claimstatushistory "
            "ALTER COLUMN new_status TYPE VARCHAR(12) "
            "USING new_status::text"
        )
    )
    CLAIM_STATUS_ENUM.drop(bind, checkfirst=True)
