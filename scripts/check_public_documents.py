import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parent.parent))

from database import SessionLocal
from sqlalchemy import text

db = SessionLocal()

try:
    query = text("""
        SELECT
            d.id,
            d.title,
            d.department_id,
            dep.name AS department_name,
            d.visibility,
            d.extraction_status,
            d.current_version
        FROM documents d
        LEFT JOIN departments dep
            ON dep.id = d.department_id
        WHERE
            d.deleted_at IS NULL
            AND d.visibility = 'public'
        ORDER BY d.id
    """)

    rows = db.execute(query).mappings().all()

    print(f"Total public documents: {len(rows)}")

    for row in rows:
        print(dict(row))

finally:
    db.close()
    