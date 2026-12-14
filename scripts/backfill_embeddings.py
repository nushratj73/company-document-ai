
import logging

from sqlalchemy.orm import Session

from database import SessionLocal
from models.document import Document
from models.document_version import DocumentVersion
from models.document_chunk import DocumentChunk
from services.text_chunking import split_text_into_chunks
from services.vector_service import index_document_version


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s",
)

logger = logging.getLogger(__name__)


def create_missing_chunks(
    db: Session,
    version: DocumentVersion,
) -> int:
    """
    Create chunks only when this document version
    does not already have chunks.
    """

    existing_count = (
        db.query(DocumentChunk)
        .filter(
            DocumentChunk.document_version_id == version.id
        )
        .count()
    )

    if existing_count > 0:
        logger.info(
            "Version %s already has %s chunks. Skipping chunk creation.",
            version.id,
            existing_count,
        )
        return existing_count

    if not version.extracted_text or not version.extracted_text.strip():
        raise ValueError(
            f"Version {version.id} has no extracted text."
        )

    chunks = split_text_into_chunks(version.extracted_text)

    if not chunks:
        raise ValueError(
            f"Version {version.id} produced no chunks."
        )

    try:
        for index, content in enumerate(chunks):
            db.add(
                DocumentChunk(
                    document_version_id=version.id,
                    chunk_index=index,
                    content=content,
                )
            )

        db.flush()

        logger.info(
            "Created %s chunks for version %s.",
            len(chunks),
            version.id,
        )

        return len(chunks)

    except Exception:
        db.rollback()
        raise


def backfill_embeddings():
    db: Session = SessionLocal()

    try:
        eligible_versions = (
            db.query(
                Document,
                DocumentVersion,
            )
            .join(
                DocumentVersion,
                DocumentVersion.document_id == Document.id,
            )
            .filter(
                Document.deleted_at.is_(None),
                Document.current_version
                == DocumentVersion.version_number,
                DocumentVersion.extraction_status == "completed",
                DocumentVersion.embedding_status.in_(
                    ["pending", "failed", "processing"]
                ),
            )
            .order_by(DocumentVersion.id.asc())
            .all()
        )

        logger.info(
            "Found %s eligible document versions.",
            len(eligible_versions),
        )

        success_count = 0
        failed_count = 0
        skipped_count = 0

        for document, version in eligible_versions:
            logger.info(
                "Processing document %s, version %s.",
                document.id,
                version.id,
            )

            try:
                chunk_count = create_missing_chunks(
                    db=db,
                    version=version,
                )

                if chunk_count == 0:
                    skipped_count += 1
                    continue

                version.embedding_status = "processing"
                db.commit()

                indexed_count = index_document_version(
                    db=db,
                    document_id=document.id,
                    version_id=version.id,
                )

                if indexed_count != chunk_count:
                    raise ValueError(
                        f"Expected {chunk_count} indexed chunks, "
                        f"but got {indexed_count}."
                    )

                version.embedding_status = "completed"
                db.commit()

                success_count += 1

                logger.info(
                    "Successfully indexed document %s, version %s: %s chunks.",
                    document.id,
                    version.id,
                    indexed_count,
                )

            except Exception:
                db.rollback()

                failed_version = (
                    db.query(DocumentVersion)
                    .filter(DocumentVersion.id == version.id)
                    .first()
                )

                if failed_version:
                    failed_version.embedding_status = "failed"
                    db.commit()

                failed_count += 1

                logger.exception(
                    "Failed to index document %s, version %s.",
                    document.id,
                    version.id,
                )

        logger.info("========== BACKFILL SUMMARY ==========")
        logger.info("Successful versions: %s", success_count)
        logger.info("Failed versions: %s", failed_count)
        logger.info("Skipped versions: %s", skipped_count)
        logger.info("======================================")

    finally:
        db.close()


if __name__ == "__main__":
    backfill_embeddings()
