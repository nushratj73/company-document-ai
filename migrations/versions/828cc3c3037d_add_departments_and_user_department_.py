
"""Add departments and user department assignment

Revision ID: 828cc3c3037d
Revises: 0d37cf21e148
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Revision identifiers
revision: str = '828cc3c3037d'
down_revision: Union[str, Sequence[str], None] = '0d37cf21e148'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create departments and assign departments to users."""

    op.create_table(
        'departments',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )

    op.create_index(
        op.f('ix_departments_id'),
        'departments',
        ['id'],
        unique=False
    )

    op.create_index(
        op.f('ix_departments_name'),
        'departments',
        ['name'],
        unique=True
    )

    op.add_column(
        'users',
        sa.Column('department_id', sa.Integer(), nullable=True)
    )

    op.create_index(
        op.f('ix_users_department_id'),
        'users',
        ['department_id'],
        unique=False
    )

    op.create_foreign_key(
        'fk_users_department_id_departments',
        'users',
        'departments',
        ['department_id'],
        ['id'],
        ondelete='SET NULL'
    )


def downgrade() -> None:
    """Remove department assignment and departments table."""

    op.drop_constraint(
        'fk_users_department_id_departments',
        'users',
        type_='foreignkey'
    )

    op.drop_index(
        op.f('ix_users_department_id'),
        table_name='users'
    )

    op.drop_column('users', 'department_id')

    op.drop_index(
        op.f('ix_departments_name'),
        table_name='departments'
    )

    op.drop_index(
        op.f('ix_departments_id'),
        table_name='departments'
    )

    op.drop_table('departments')
