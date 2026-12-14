from database import SessionLocal
from sqlalchemy import text

db = SessionLocal()

try:
    query = text("""
        SELECT
            u.email,
            u.department_id,
            d.name AS department_name,
            r.name AS role_name
        FROM users u
        LEFT JOIN departments d ON d.id = u.department_id
        LEFT JOIN roles r ON r.id = u.role_id
        WHERE u.email IN (
            'mahi@gmail.com',
            'rahi@gmail.com',
            'shahi@gmail.com',
            'admin@gmail.com'
        )
        ORDER BY u.email
    """)

    rows = db.execute(query).mappings().all()

    for row in rows:
        print(dict(row))

finally:
    db.close()