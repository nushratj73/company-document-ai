"""add document full text search gin index

Revision ID: c73048aecf4e
Revises: b83e21d807a8
Create Date: 2026-12-02 16:49:28.292217

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c73048aecf4e'
down_revision: Union[str, Sequence[str], None] = 'b83e21d807a8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create GIN index for document full-text search."""

    op.execute("""
        CREATE INDEX ix_documents_search_vector_gin
        ON documents
        USING GIN (
            to_tsvector(
                'english'::regconfig,
                COALESCE(title, '') || ' ' ||
                COALESCE(original_filename, '') || ' ' ||
                COALESCE(extracted_text, '')
            )
        )
        WHERE deleted_at IS NULL;
    """)


def downgrade() -> None:
    """Remove GIN index."""

    op.execute("""
        DROP INDEX IF EXISTS ix_documents_search_vector_gin;
    """)