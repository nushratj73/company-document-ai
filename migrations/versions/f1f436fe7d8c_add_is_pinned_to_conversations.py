"""add is_pinned to conversations

Revision ID: f1f436fe7d8c
Revises: a7c487810f93
Create Date: 2026-12-12 11:13:55.265123

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f1f436fe7d8c'
down_revision: Union[str, Sequence[str], None] = 'a7c487810f93'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "ai_conversations",
        sa.Column(
            "is_pinned",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )

    op.alter_column(
        "ai_conversations",
        "is_pinned",
        server_default=None,
    )


def downgrade() -> None:
    op.drop_column("ai_conversations", "is_pinned")

