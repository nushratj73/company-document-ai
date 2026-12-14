import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parent.parent))

from database import SessionLocal
from sqlalchemy import text

db = SessionLocal()

try:
    query = text("""
        SELECT
            d.id AS document_id,
            d.title,
            d.department_id,
            dep.name AS department_name,
            dc.chunk_index,
            LEFT(dc.content, 250) AS chunk_preview
        FROM documents d
        JOIN document_versions dv
            ON dv.document_id = d.id
            AND dv.version_number = d.current_version
        JOIN document_chunks dc
            ON dc.document_version_id = dv.id
        LEFT JOIN departments dep
            ON dep.id = d.department_id
        WHERE d.deleted_at IS NULL
          AND d.visibility = 'public'
          AND d.extraction_status = 'completed'
          AND dv.extraction_status = 'completed'
        ORDER BY d.id, dc.chunk_index
    """)

    rows = db.execute(query).mappings().all()

    for row in rows:
        print(dict(row))

finally:
    db.close()