
import hashlib
from pathlib import Path

from sqlalchemy import select

from database import SessionLocal
from models.document import Document
from models.document_version import DocumentVersion


BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "private_storage" / "documents"


def calculate_sha256(file_path: Path) -> str:
    """Calculate SHA-256 hash without loading the entire file into memory."""

    sha256 = hashlib.sha256()

    with file_path.open("rb") as file:
        while True:
            chunk = file.read(1024 * 1024)

            if not chunk:
                break

            sha256.update(chunk)

    return sha256.hexdigest()


def main():
    db = SessionLocal()

    document_updated = 0
    version_updated = 0
    missing_files = 0
    errors = 0

    try:
        STORAGE_DIR.mkdir(parents=True, exist_ok=True)

        print("Starting file hash backfill...")
        print(f"Storage directory: {STORAGE_DIR}")

        # Process Documents
        documents = db.scalars(
            select(Document).where(
                Document.file_hash.is_(None)
            )
        ).all()

        for document in documents:
            file_path = STORAGE_DIR / document.stored_filename

            if not file_path.is_file():
                print(
                    f"[MISSING DOCUMENT] ID={document.id}: "
                    f"{document.stored_filename}"
                )
                missing_files += 1
                continue

            try:
                document.file_hash = calculate_sha256(file_path)
                document_updated += 1

                print(f"[DOCUMENT OK] ID={document.id}")

            except OSError as exc:
                print(f"[DOCUMENT ERROR] ID={document.id}: {exc}")
                errors += 1

        # Process Document Versions
        versions = db.scalars(
            select(DocumentVersion).where(
                DocumentVersion.file_hash.is_(None)
            )
        ).all()

        for version in versions:
            file_path = STORAGE_DIR / version.stored_filename

            if not file_path.is_file():
                print(
                    f"[MISSING VERSION] ID={version.id}: "
                    f"{version.stored_filename}"
                )
                missing_files += 1
                continue

            try:
                version.file_hash = calculate_sha256(file_path)
                version_updated += 1

                print(f"[VERSION OK] ID={version.id}")

            except OSError as exc:
                print(f"[VERSION ERROR] ID={version.id}: {exc}")
                errors += 1

        # Save successful hash updates
        db.commit()

        print("\n========== BACKFILL SUMMARY ==========")
        print(f"Documents updated: {document_updated}")
        print(f"Versions updated: {version_updated}")
        print(f"Missing files: {missing_files}")
        print(f"Errors: {errors}")
        print("======================================")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()
