
import os

from dotenv import load_dotenv
from qdrant_client import QdrantClient

# Load environment variables
load_dotenv()

# Qdrant configuration
QDRANT_URL = os.getenv("QDRANT_URL")
QDRANT_API_KEY = os.getenv("QDRANT_API_KEY")

COLLECTION_NAME = "company_documents"
VECTOR_SIZE = 768

# Validate credentials
if not QDRANT_URL or not QDRANT_API_KEY:
    raise ValueError("Qdrant credentials are missing from .env")

# Create Qdrant client
qdrant_client = QdrantClient(
    url=QDRANT_URL,
    api_key=QDRANT_API_KEY,
)


def check_qdrant_connection():
    """
    Check Qdrant connection and collection availability.
    """

    collections = qdrant_client.get_collections()

    collection_names = [
        collection.name
        for collection in collections.collections
    ]

    if COLLECTION_NAME not in collection_names:
        raise ValueError(
            f"Collection '{COLLECTION_NAME}' was not found"
        )

    return True
