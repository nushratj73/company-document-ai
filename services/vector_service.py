from qdrant_client.models import (
    PointStruct,
    Filter,
    FieldCondition,
    MatchValue,
)

from sqlalchemy import or_
from sqlalchemy.orm import Session

from models.role import Role
from models.document import Document
from models.document_version import DocumentVersion
from models.document_chunk import DocumentChunk

from services.embedding_service import (
    generate_document_embedding,
    generate_query_embedding,
)

from services.qdrant_service import (
    qdrant_client,
    COLLECTION_NAME,
    VECTOR_SIZE,
)

def save_chunk_to_qdrant(
    chunk_id: int,
    document_id: int,
    document_version_id: int,
    version_number: int,
    department_id: int,
    chunk_index: int,
    visibility: str,
    content: str,
):
    """
    Generate an embedding for a document chunk
    and save it to Qdrant.
    """

    # Step 1: Generate embedding using Gemini
    vector = generate_document_embedding(content)

    # Step 2: Validate vector dimension
    if len(vector) != VECTOR_SIZE:
        raise ValueError(
            f"Expected vector size {VECTOR_SIZE}, "
            f"but received {len(vector)}"
        )

    # Step 3: Create Qdrant point
    point = PointStruct(
        id=chunk_id,
        vector=vector,
        payload={
            "chunk_id": chunk_id,
            "document_id": document_id,
            "document_version_id": document_version_id,
            "version_number": version_number,
            "department_id": department_id,
            "chunk_index": chunk_index,
            "visibility": visibility,
        },
    )

    # Step 4: Save point to Qdrant
    qdrant_client.upsert(
        collection_name=COLLECTION_NAME,
        points=[point],
        wait=True,
    )

    return True


def get_document_chunks_for_embedding(
    db,
    document_id: int,
    version_id: int,
):
    """
    Retrieve document chunks and their metadata
    from PostgreSQL for embedding generation.
    """

    results = (
        db.query(
            DocumentChunk,
            DocumentVersion,
            Document,
        )
        .join(
            DocumentVersion,
            DocumentChunk.document_version_id
            == DocumentVersion.id,
        )
        .join(
            Document,
            DocumentVersion.document_id
            == Document.id,
        )
        .filter(
            Document.id == document_id,
            DocumentVersion.id == version_id,
            Document.deleted_at.is_(None),
            Document.current_version
            == DocumentVersion.version_number,
            DocumentVersion.extraction_status == "completed",
        )
        .order_by(DocumentChunk.chunk_index.asc())
        .all()
    )

    return results


def index_document_version(
    db,
    document_id: int,
    version_id: int,
):
    """
    Generate embeddings for all chunks of a document version,
    save them to Qdrant, and remove stale vectors after
    successful indexing.
    """

    results = get_document_chunks_for_embedding(
        db=db,
        document_id=document_id,
        version_id=version_id,
    )

    # Safety check: Never delete existing vectors
    # when no eligible PostgreSQL chunks are found.
    if not results:
        raise ValueError(
            f"No eligible chunks found for document "
            f"{document_id}, version {version_id}"
        )

    indexed_count = 0

    # Keep track of valid PostgreSQL chunk IDs
    valid_chunk_ids = set()

    # Step 1: Index every chunk
    for chunk, version, document in results:
        save_chunk_to_qdrant(
            chunk_id=chunk.id,
            document_id=document.id,
            document_version_id=version.id,
            version_number=version.version_number,
            department_id=document.department_id,
            chunk_index=chunk.chunk_index,
            visibility=document.visibility,
            content=chunk.content,
        )

        valid_chunk_ids.add(chunk.id)
        indexed_count += 1

    # Step 2: Clean up stale vectors only after
    # every new chunk has been indexed successfully
    deleted_count = delete_stale_document_version_vectors(
        document_version_id=version_id,
        valid_chunk_ids=valid_chunk_ids,
    )

    logger_message = (
        f"Document version {version_id}: "
        f"{indexed_count} chunks indexed, "
        f"{deleted_count} stale vectors deleted."
    )

    print(logger_message)

    return indexed_count


def delete_stale_document_version_vectors(
    document_version_id: int,
    valid_chunk_ids: set[int],
):
    """
    Delete outdated Qdrant points while keeping
    vectors belonging to valid PostgreSQL chunks.
    """

    scroll_offset = None
    stale_point_ids = []

    while True:
        records, next_offset = qdrant_client.scroll(
            collection_name=COLLECTION_NAME,
            scroll_filter=Filter(
                must=[
                    FieldCondition(
                        key="document_version_id",
                        match=MatchValue(value=document_version_id),
                    )
                ]
            ),
            limit=100,
            offset=scroll_offset,
            with_payload=False,
            with_vectors=False,
        )

        for record in records:
            if record.id not in valid_chunk_ids:
                stale_point_ids.append(record.id)

        if next_offset is None:
            break

        scroll_offset = next_offset

    if stale_point_ids:
        qdrant_client.delete(
            collection_name=COLLECTION_NAME,
            points_selector=stale_point_ids,
            wait=True,
        )

    return len(stale_point_ids)

       

def delete_document_version_vectors(document_version_id: int):
    """
    Delete all Qdrant vectors belonging to a document version.
    """

    qdrant_client.delete(
        collection_name=COLLECTION_NAME,
        points_selector=Filter(
            must=[
                FieldCondition(
                    key="document_version_id",
                    match=MatchValue(value=document_version_id),
                )
            ]
        ),
        wait=True,
    )

    return True

def search_similar_chunks(
    query: str,
    limit: int = 5,
):
    """
    Search Qdrant for document chunks
    semantically similar to the user's query.
    """

    # Step 1: Generate embedding for user query
    query_vector = generate_query_embedding(query)

    # Step 2: Validate vector dimension
    if len(query_vector) != VECTOR_SIZE:
        raise ValueError(
            f"Expected vector size {VECTOR_SIZE}, "
            f"but received {len(query_vector)}"
        )

    # Step 3: Search Qdrant
    results = qdrant_client.query_points(
        collection_name=COLLECTION_NAME,
        query=query_vector,
        limit=limit,
        with_payload=True,
        with_vectors=False,
    )

    # Step 4: Return matching points
    return results.points
def search_authorized_chunks(
    db: Session,
    current_user,
    query: str,
    limit: int = 5,
):
    """
    Retrieve semantically similar document chunks
    and validate user access through PostgreSQL.

    This function is intended for the AI Assistant,
    not the Dashboard document search.
    """

    # Step 1: Validate the question
    if not query or not query.strip():
        return []
    
    # Prevent excessively large search requests
    limit = max(1, min(limit, 20))

    # Step 2: Retrieve similar chunks from Qdrant
    qdrant_results = search_similar_chunks(
        query=query.strip(),
        limit=limit,
    )

    if not qdrant_results:
        return []

    # Step 3: Collect valid PostgreSQL chunk IDs
    chunk_ids = []

    for point in qdrant_results:
        try:
            chunk_id = int(point.id)
            
            if chunk_id > 0 and chunk_id not in chunk_ids:
                chunk_ids.append(chunk_id)

        except (ValueError, TypeError):
            continue

    if not chunk_ids:
        return []

    # Step 4: Identify the user's role
    user_role = None

    if current_user.role_id is not None:
        user_role = (
            db.query(Role)
            .filter(Role.id == current_user.role_id)
            .first()
        )

    is_admin = (
        user_role is not None
        and user_role.name.strip().lower() == "admin"
    )

    # Step 5: Retrieve matching chunks from PostgreSQL
    db_query = (
        db.query(
            DocumentChunk,
            DocumentVersion,
            Document,
        )
        .join(
            DocumentVersion,
            DocumentChunk.document_version_id == DocumentVersion.id,
        )
        .join(
            Document,
            DocumentVersion.document_id == Document.id,
        )
        .filter(
            DocumentChunk.id.in_(chunk_ids),
            Document.deleted_at.is_(None),
            Document.extraction_status == "completed",
            DocumentVersion.extraction_status == "completed",
            Document.current_version == DocumentVersion.version_number,
        )
    )

     # Step 6: Apply document access rules
    if not is_admin:
        db_query = db_query.filter(
            or_(
                Document.visibility == "public",
                Document.department_id == current_user.department_id,
            )
        )

    authorized_rows = db_query.all()

    # Step 7 : Map authorized database results by chunk ID
    authorized_by_id = {
        chunk.id: (chunk, version, document)
        for chunk, version, document in authorized_rows
    }

    # Step 8: Preserve Qdrant similarity order
    final_results = []

    for point in qdrant_results:
        try:
            chunk_id = int(point.id)
        except (ValueError, TypeError):
            continue

        if chunk_id not in authorized_by_id:
            continue

        chunk, version, document = authorized_by_id[chunk_id]

        final_results.append({
            "chunk_id": chunk.id,
            "content": chunk.content,

            # Document information
            "document_id": document.id,
            "document_title": document.title,

            # Exact version information
            "document_version_id": version.id,
            "version_number": version.version_number,
            "original_filename": version.original_filename,

            # Access and retrieval information
            "department_id": document.department_id,
            "visibility": document.visibility,
            "score": point.score,
        })

    return final_results