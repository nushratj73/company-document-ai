
"""add document soft delete

Revision ID: 3e428b41ea38
Revises: ce7d85eb4092
Create Date: 2026-11-17 16:57:54.498789
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '3e428b41ea38'
down_revision: Union[str, Sequence[str], None] = 'ce7d85eb4092'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'documents',
        sa.Column(
            'deleted_at',
            sa.DateTime(timezone=True),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column('documents', 'deleted_at')
