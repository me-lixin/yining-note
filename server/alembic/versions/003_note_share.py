"""note share_token + is_shared

Revision ID: 003_note_share
Revises: 002_note_versions
Create Date: 2026-11-29

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "003_note_share"
down_revision: Union[str, Sequence[str], None] = "002_note_versions"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("notes") as batch:
        batch.add_column(sa.Column("share_token", sa.String(length=32), nullable=True))
        batch.add_column(
            sa.Column("is_shared", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch.create_index("ix_notes_share_token", ["share_token"], unique=True)


def downgrade() -> None:
    with op.batch_alter_table("notes") as batch:
        batch.drop_index("ix_notes_share_token")
        batch.drop_column("is_shared")
        batch.drop_column("share_token")
