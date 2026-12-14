from datetime import datetime
from pydantic import BaseModel, ConfigDict


class DocumentResponse(BaseModel):
    id: int
    title: str
    original_filename: str
    content_type: str
    file_size: int
    department_id: int
    visibility: str
    uploaded_by: int
    created_at: datetime
    current_version: int
    extraction_status: str

    model_config = ConfigDict(from_attributes=True)

class DocumentVersionResponse(BaseModel):
    id: int
    document_id: int
    version_number: int
    original_filename: str
    file_size: int
    uploaded_by: int
    uploader_name: str
    uploader_email: str
    created_at: datetime
    extraction_status: str

    model_config = ConfigDict(from_attributes=True)
