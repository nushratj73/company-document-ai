
import logging

from database import SessionLocal
from models.document import Document
from models.document_version import DocumentVersion
from models.document_chunk import DocumentChunk

from services.document_extraction import extract_document_text
from services.text_chunking import split_text_into_chunks
from services.vector_service import (
    index_document_version,
    delete_document_version_vectors,
)


logger = logging.getLogger(__name__)


def process_document(
    document_id: int,
    version_id: int,
    version_number: int,
    file_path: str,
):
    """
    Extract document text, create chunks,
    save them in PostgreSQL, and index them in Qdrant.
    """

    db = SessionLocal()

    try:
        # Step 1: Find document and its version
        document = db.get(Document, document_id)
        version = db.get(DocumentVersion, version_id)

        if (
    document is None
    or version is None
    or version.document_id != document_id
    or version.version_number != version_number
):
            logger.error(
                "Document/version mismatch: document_id=%s, version_id=%s",
                document_id,
                version_id,
            )
            return

        # Step 2: Extract document text
        try:
            extracted_text = extract_document_text(file_path)

            if extracted_text:
                extraction_status = "completed"
            else:
                extraction_status = "no_text"

            extraction_error = None

        except Exception as exc:
            extracted_text = None
            extraction_status = "failed"
            extraction_error = str(exc)[:1000]

            logger.exception(
                "Document text extraction failed: document_id=%s",
                document_id,
            )

        # Step 3: Split extracted text into chunks
        if extraction_status == "completed":
            chunk_contents = split_text_into_chunks(extracted_text)
        else:
            chunk_contents = []

        # Step 4: Replace existing chunks only
        # after successful text extraction.

        if extraction_status in ("completed", "no_text"):
            db.query(DocumentChunk).filter(
                 DocumentChunk.document_version_id == version.id
            ).delete(synchronize_session=False)

            # Step 5: Save new chunks in PostgreSQL
        for chunk_index, chunk_content in enumerate(chunk_contents):
            db.add(
                DocumentChunk(
                document_version_id=version.id,
                chunk_index=chunk_index,
                content=chunk_content,
            )
        )
        # Step 6: Update document version
        version.extracted_text = extracted_text
        version.extraction_status = extraction_status
        version.extraction_error = extraction_error

        # Embedding status
        if(
    document.current_version == version_number
    and extraction_status == "completed"
    and chunk_contents
):
            version.embedding_status = "pending"
        else:
            version.embedding_status = "skipped"

        # Update current document only if this is
        # still the latest version
        if document.current_version == version_number:
            document.extracted_text = extracted_text
            document.extraction_status = extraction_status
            document.extraction_error = extraction_error

        
        # Step 7: Commit PostgreSQL changes first
        db.commit()

        # Step 7.1: Remove old Qdrant vectors
        # when the current version has no searchable chunks.
        if (
            document.current_version == version_number
            and extraction_status in ("no_text", "completed")
            and not chunk_contents
        ):
            try:
                delete_document_version_vectors(
                    document_version_id=version_id
                )

                logger.info(
                    "Old Qdrant vectors deleted: document_id=%s, version_id=%s",
                    document_id,
                    version_id,
                )

            except Exception:
                logger.exception(
                    "Failed to delete old Qdrant vectors: document_id=%s, version_id=%s",
                    document_id,
                    version_id,
                )

        # Step 8: Generate embeddings and save to Qdrant
        # Only index the current version.
        if (
            document.current_version == version_number
            and extraction_status == "completed"
            and chunk_contents
        ):
            try:
                version.embedding_status = "processing"
                db.commit()

                indexed_count = index_document_version(
                    db=db,
                    document_id=document_id,
                    version_id=version_id,
                )

                if indexed_count == len(chunk_contents):
                    version.embedding_status = "completed"
                else:
                    version.embedding_status = "failed"

                    logger.error(
                        "Embedding count mismatch: expected=%s, indexed=%s",
                        len(chunk_contents),
                        indexed_count,
                    )

                db.commit()

            except Exception:
                db.rollback()

                # Save failed status without losing extracted text
                version = db.get(DocumentVersion, version_id)

                if version is not None:
                    version.embedding_status = "failed"
                    db.commit()

                logger.exception(
                    "Qdrant indexing failed: document_id=%s, version_id=%s",
                    document_id,
                    version_id,
                )

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()
