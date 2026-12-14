
from unittest.mock import patch

from services.vector_service import save_chunk_to_qdrant
import pytest
from types import SimpleNamespace
from services.vector_service import index_document_version
from services.vector_service import (
        delete_stale_document_version_vectors,
    )
from services.vector_service import (
        delete_document_version_vectors,
    )

@patch("services.vector_service.qdrant_client")
@patch("services.vector_service.generate_document_embedding")
def test_save_chunk_to_qdrant_success(
    mock_embedding,
    mock_qdrant,
):
    # Arrange: Mock a valid 768-dimensional embedding
    mock_embedding.return_value = [0.1] * 768

    # Act: Save one document chunk
    result = save_chunk_to_qdrant(
        chunk_id=1,
        document_id=10,
        document_version_id=20,
        version_number=1,
        department_id=5,
        chunk_index=0,
        visibility="department",
        content="This is a test document chunk.",
    )

    # Assert: Embedding was generated
    mock_embedding.assert_called_once_with(
        "This is a test document chunk."
    )

    # Assert: Qdrant upsert was called
    mock_qdrant.upsert.assert_called_once()

    # Assert: Function returned True
    assert result is True

    # Check the saved Qdrant point
    saved_point = mock_qdrant.upsert.call_args.kwargs["points"][0]

    assert saved_point.id == 1
    assert len(saved_point.vector) == 768
    assert saved_point.payload["document_id"] == 10
    assert saved_point.payload["document_version_id"] == 20
    assert saved_point.payload["department_id"] == 5
    assert saved_point.payload["visibility"] == "department"


@patch("services.vector_service.qdrant_client")
@patch("services.vector_service.generate_document_embedding")
def test_save_chunk_rejects_wrong_vector_dimension(
    mock_embedding,
    mock_qdrant,
):
    # Arrange: Return an invalid 100-dimensional vector
    mock_embedding.return_value = [0.1] * 100

    # Act & Assert: Wrong dimension should raise ValueError
    with pytest.raises(ValueError, match="Expected vector size 768"):
        save_chunk_to_qdrant(
            chunk_id=2,
            document_id=10,
            document_version_id=20,
            version_number=1,
            department_id=5,
            chunk_index=0,
            visibility="department",
            content="Test document chunk.",
        )

    # Qdrant must not receive invalid vectors
    mock_qdrant.upsert.assert_not_called()

@patch("services.vector_service.delete_stale_document_version_vectors")
@patch("services.vector_service.get_document_chunks_for_embedding")
def test_index_document_version_rejects_empty_chunks(
    mock_get_chunks,
    mock_delete_stale,
):


    # Arrange: No eligible chunks found
    mock_get_chunks.return_value = []

    # Act & Assert
    with pytest.raises(
        ValueError,
        match="No eligible chunks found",
    ):
        index_document_version(
            db=None,
            document_id=10,
            version_id=20,
        )

    # Existing Qdrant vectors must remain untouched
    mock_delete_stale.assert_not_called()


@patch("services.vector_service.delete_stale_document_version_vectors")
@patch("services.vector_service.save_chunk_to_qdrant")
@patch("services.vector_service.get_document_chunks_for_embedding")
def test_index_document_version_success(
    mock_get_chunks,
    mock_save_chunk,
    mock_delete_stale,
):
    from services.vector_service import index_document_version

    # Arrange: Create two dummy chunks
    chunk1 = SimpleNamespace(
        id=101,
        chunk_index=0,
        content="First test chunk",
    )

    chunk2 = SimpleNamespace(
        id=102,
        chunk_index=1,
        content="Second test chunk",
    )

    version = SimpleNamespace(
        id=20,
        version_number=1,
    )

    document = SimpleNamespace(
        id=10,
        department_id=5,
        visibility="department",
    )

    mock_get_chunks.return_value = [
        (chunk1, version, document),
        (chunk2, version, document),
    ]

    mock_delete_stale.return_value = 0

    # Act
    result = index_document_version(
        db=None,
        document_id=10,
        version_id=20,
    )

    # Assert: Both chunks were indexed
    assert mock_save_chunk.call_count == 2

    # Assert: Stale cleanup happened after indexing
    mock_delete_stale.assert_called_once_with(
        document_version_id=20,
        valid_chunk_ids={101, 102},
    )

    # Assert: Two chunks were indexed
    assert result == 2

@patch("services.vector_service.qdrant_client")
def test_delete_stale_document_version_vectors(
    mock_qdrant,
):
  # Arrange: Qdrant contains three points
    mock_qdrant.scroll.return_value = (
        [
            SimpleNamespace(id=101),
            SimpleNamespace(id=102),
            SimpleNamespace(id=103),
        ],
        None,
    )

    # Act: Only chunk 101 and 102 are valid
    result = delete_stale_document_version_vectors(
        document_version_id=20,
        valid_chunk_ids={101, 102},
    )

    # Assert: Only stale point 103 was deleted
    mock_qdrant.delete.assert_called_once_with(
        collection_name="company_documents",
        points_selector=[103],
        wait=True,
    )

    assert result == 1

@patch("services.vector_service.qdrant_client")
def test_delete_stale_vectors_handles_pagination(
    mock_qdrant,
):
    
    # Arrange: First page contains 2 points
    first_page = (
        [
            SimpleNamespace(id=201),
            SimpleNamespace(id=202),
        ],
        "next-page",
    )

    # Second page contains 2 more points
    second_page = (
        [
            SimpleNamespace(id=203),
            SimpleNamespace(id=204),
        ],
        None,
    )

    mock_qdrant.scroll.side_effect = [
        first_page,
        second_page,
    ]

    # Act: Only point 201 is valid
    result = delete_stale_document_version_vectors(
        document_version_id=30,
        valid_chunk_ids={201},
    )

    # Assert: Both pages were fetched
    assert mock_qdrant.scroll.call_count == 2

    # Assert: Only stale points were deleted
    mock_qdrant.delete.assert_called_once_with(
        collection_name="company_documents",
        points_selector=[202, 203, 204],
        wait=True,
    )

    assert result == 3

@patch("services.vector_service.delete_stale_document_version_vectors")
@patch("services.vector_service.save_chunk_to_qdrant")
@patch("services.vector_service.get_document_chunks_for_embedding")
def test_index_document_version_does_not_cleanup_after_indexing_failure(
    mock_get_chunks,
    mock_save_chunk,
    mock_delete_stale,
):
    

    chunk1 = SimpleNamespace(
        id=301,
        chunk_index=0,
        content="First chunk",
    )

    chunk2 = SimpleNamespace(
        id=302,
        chunk_index=1,
        content="Second chunk",
    )

    version = SimpleNamespace(
        id=40,
        version_number=1,
    )

    document = SimpleNamespace(
        id=15,
        department_id=5,
        visibility="department",
    )

    mock_get_chunks.return_value = [
        (chunk1, version, document),
        (chunk2, version, document),
    ]

    # First chunk succeeds, second chunk fails
    mock_save_chunk.side_effect = [
        True,
        RuntimeError("Simulated Qdrant failure"),
    ]

    with pytest.raises(
        RuntimeError,
        match="Simulated Qdrant failure",
    ):
        index_document_version(
            db=None,
            document_id=15,
            version_id=40,
        )

    # Cleanup must never happen after partial indexing
    mock_delete_stale.assert_not_called()


@patch("services.vector_service.qdrant_client")
def test_delete_document_version_vectors(mock_qdrant):
   

    # Act
    result = delete_document_version_vectors(
        document_version_id=50,
    )

    # Assert: Qdrant delete was called once
    mock_qdrant.delete.assert_called_once()

    call_kwargs = mock_qdrant.delete.call_args.kwargs

    assert call_kwargs["collection_name"] == "company_documents"
    assert call_kwargs["wait"] is True

    # Verify the filter targets the correct document version
    selector = call_kwargs["points_selector"]

    assert selector.must[0].key == "document_version_id"
    assert selector.must[0].match.value == 50

    assert result is True
