
import uuid
import zipfile
import shutil
import hashlib
from pathlib import Path

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from sqlalchemy import select, or_, func
from sqlalchemy.orm import Session

from database import get_db
from dependencies import require_permission
from models import document
from models.document import Document
from models.user import User
from models.department import Department
from models.role import Role
from schemas.document import ( DocumentResponse ,  DocumentVersionResponse,)
from services.document_extraction import extract_document_text
from fastapi.responses import FileResponse, HTMLResponse
from models.document_version import DocumentVersion
from models.document_chunk import DocumentChunk
from html import escape
from services.document_processing import process_document
from sqlalchemy import literal_column
import traceback
router = APIRouter(
    prefix="/documents",
    tags=["Documents"],
)

# Private storage location
BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "private_storage" / "documents"

# Maximum upload size: 30 MB
MAX_FILE_SIZE = 30 * 1024 * 1024

ALLOWED_EXTENSIONS = {".pdf", ".docx"}

def calculate_file_hash(file_path: Path) -> str:
    """Calculate SHA-256 hash of a file."""

    sha256 = hashlib.sha256()

    with file_path.open("rb") as uploaded_file:
        while True:
            chunk = uploaded_file.read(1024 * 1024)

            if not chunk:
                break

            sha256.update(chunk)

    return sha256.hexdigest()


def get_user_role_name(
    current_user: User,
    db: Session,
) -> str:
    """
    Get the user's role name from the database Role table.
    """

    if current_user.role_id is None:
        return ""

    role = db.get(Role, current_user.role_id)

    if role is None:
        return ""

    return role.name.strip().lower()


def validate_document_file(
    file_path: Path,
    extension: str,
):
    # Check PDF file signature
    if extension == ".pdf":
        with file_path.open("rb") as uploaded_file:
            signature = uploaded_file.read(5)

        if signature != b"%PDF-":
            raise HTTPException(
                status_code=400,
                detail="Invalid PDF file",
            )

    # Check DOCX file structure
    elif extension == ".docx":
        try:
            with zipfile.ZipFile(file_path, "r") as docx_file:
                if "word/document.xml" not in docx_file.namelist():
                    raise HTTPException(
                        status_code=400,
                        detail="Invalid DOCX file",
                    )

        except zipfile.BadZipFile:
            raise HTTPException(
                status_code=400,
                detail="Invalid DOCX file",
            )


@router.post(
    "/upload",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
def upload_document(
     background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    department_id: int | None = Form(default=None),
     visibility: str = Form(default="private"),
    current_user: User = Depends(
        require_permission("document_create")
    ),
    db: Session = Depends(get_db),
):
    # Identify user's role using the database
    user_role = get_user_role_name(current_user, db)

    # Decide which department will own this document
    if user_role == "admin":


        # Admin must select a target department
        if department_id is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Admin must select a department for the document",
            )

        target_department_id = department_id

    else:

        # Other upload-authorized users must use their own department
        if current_user.department_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is not assigned to a department",
            )

        # Prevent uploading to another department
        if (
            department_id is not None
            and department_id != current_user.department_id
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only upload documents to your own department",
            )

        target_department_id = current_user.department_id

    # Verify that the target department exists
    department = db.get(Department, target_department_id)

    if department is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected department does not exist",
        )

    # Check original filename
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename is required",
        )

    original_filename = Path(
        file.filename.replace("\\", "/")
    ).name

    extension = Path(original_filename).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF and DOCX files are allowed",
        )

    # Prepare document title
    document_title = (
        title.strip()
        if title and title.strip()
        else Path(original_filename).stem
    )

    if len(document_title) > 255:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Document title cannot exceed 255 characters",
        )

    # Generate a safe, unique filename
    stored_filename = f"{uuid.uuid4().hex}{extension}"

    STORAGE_DIR.mkdir(parents=True, exist_ok=True)

    final_path = STORAGE_DIR / stored_filename
    temporary_path = STORAGE_DIR / f"{stored_filename}.uploading"

    file_size = 0

    try:
        # Save file in chunks and enforce size limit
        with temporary_path.open("wb") as destination:
            while True:
                chunk = file.file.read(1024 * 1024)

                if not chunk:
                    break

                file_size += len(chunk)

                if file_size > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail="File size cannot exceed 30 MB",
                    )

                destination.write(chunk)

        if file_size == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Empty files are not allowed",
            )

        # Validate actual file structure
        validate_document_file(
            temporary_path,
            extension,
        )

                # Calculate SHA-256 hash
        file_hash = calculate_file_hash(temporary_path)

        # Check duplicate file in the same department
        existing_document = db.scalar(
            select(Document).where(
                Document.department_id == target_department_id,
                Document.file_hash == file_hash,
                Document.deleted_at.is_(None),
            )
        )

        if existing_document:
            raise HTTPException(
                status_code=409,
                detail="This file already exists in your department.",
            )

        # Move validated file to its final private location
        temporary_path.replace(final_path)

        content_type = (
            "application/pdf"
            if extension == ".pdf"
            else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )

         # Extraction will run in the background
        extracted_text = None
        extraction_status = "pending"
        extraction_error = None

        # Create database record
        new_document = Document(
            title=document_title,
            original_filename=original_filename,
            stored_filename=stored_filename,
            storage_path=str(final_path),
            content_type=content_type,
            file_size=file_size,
            file_hash=file_hash,
            department_id=target_department_id,
            visibility=visibility,
            uploaded_by=current_user.id,
            extracted_text=extracted_text,
            extraction_status=extraction_status,
            extraction_error=extraction_error,
        )

        # Save the main document first
        db.add(new_document)
        db.flush()

        # Create Version 1 history record
        first_version = DocumentVersion(
            document_id=new_document.id,
            version_number=1,
            original_filename=original_filename,
            stored_filename=stored_filename,
            storage_path=str(final_path),
            content_type=content_type,
            file_size=file_size,
            file_hash=file_hash,
            uploaded_by=current_user.id,
            extracted_text=extracted_text,
            extraction_status=extraction_status,
            extraction_error=extraction_error,
        )

        db.add(first_version)

        # Save document and version history together
        db.commit()
        db.refresh(new_document)
        db.refresh(first_version)
         # Schedule document processing after database commit
        background_tasks.add_task(
            process_document,
            new_document.id,
            first_version.id,
            first_version.version_number,
            str(final_path),
        )

        return new_document

    except Exception:
        db.rollback()

        # Remove temporary or final file if upload fails
        temporary_path.unlink(missing_ok=True)
        final_path.unlink(missing_ok=True)

        raise

    finally:
        file.file.close()

@router.post(
    "/{document_id}/versions",
    response_model=DocumentVersionResponse,
    status_code=status.HTTP_201_CREATED,
)
def upload_document_version(
    document_id: int,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_user: User = Depends(
        require_permission("document_update")
    ),
    db: Session = Depends(get_db),
):
    # Lock the document row to prevent concurrent version numbering
    document = db.scalar(
        select(Document)
        .where(Document.id == document_id)
        .with_for_update()
    )

    if document is None or document.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    # Identify user's role using the database
    user_role = get_user_role_name(current_user, db)


    if user_role != "admin":
        if current_user.department_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is not assigned to a department",
            )

        if document.department_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to update this document",
            )

    # Validate filename
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Filename is required",
        )

    original_filename = Path(
        file.filename.replace("\\", "/")
    ).name

    extension = Path(original_filename).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF and DOCX files are allowed",
        )

    # Generate unique storage filename
    stored_filename = f"{uuid.uuid4().hex}{extension}"

    STORAGE_DIR.mkdir(parents=True, exist_ok=True)

    final_path = STORAGE_DIR / stored_filename
    temporary_path = STORAGE_DIR / f"{stored_filename}.uploading"

    file_size = 0

    try:
        # Save uploaded file and enforce size limit
        with temporary_path.open("wb") as destination:
            while True:
                chunk = file.file.read(1024 * 1024)

                if not chunk:
                    break

                file_size += len(chunk)

                if file_size > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail="File size cannot exceed 30 MB",
                    )

                destination.write(chunk)

        if file_size == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Empty files are not allowed",
            )

        # Validate actual file structure
        validate_document_file(
            temporary_path,
            extension,
        )
        # Calculate SHA-256 hash
        file_hash = calculate_file_hash(temporary_path)
        temporary_path.replace(final_path)

                # Check duplicate in current document
        existing_current_file = (
            document.file_hash == file_hash
        )

        # Check duplicate in version history
        existing_version = db.scalar(
            select(DocumentVersion).where(
                DocumentVersion.document_id == document.id,
                DocumentVersion.file_hash == file_hash,
            )
        )

        if existing_current_file or existing_version:
            raise HTTPException(
                status_code=409,
                detail="This file already exists in this document's version history.",
            )

        content_type = (
            "application/pdf"
            if extension == ".pdf"
            else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )

         # Extraction will run in the background
        extracted_text = None
        extraction_status = "pending"
        extraction_error = None

        # Calculate next version number
        next_version = document.current_version + 1

        # Create version history record
        new_version = DocumentVersion(
            document_id=document.id,
            version_number=next_version,
            original_filename=original_filename,
            stored_filename=stored_filename,
            storage_path=str(final_path),
            content_type=content_type,
            file_size=file_size,
            file_hash=file_hash,
            uploaded_by=current_user.id,
            extracted_text=extracted_text,
            extraction_status=extraction_status,
            extraction_error=extraction_error,
        )

        # Update current document information
        document.original_filename = original_filename
        document.stored_filename = stored_filename
        document.storage_path = str(final_path)
        document.content_type = content_type
        document.file_size = file_size
        document.file_hash = file_hash
        document.extracted_text = extracted_text
        document.extraction_status = extraction_status
        document.extraction_error = extraction_error
        document.current_version = next_version

          # Add new version to database
        db.add(new_version)

        # Save document and version history
        db.commit()
        db.refresh(new_version)

         # Schedule background processing
        background_tasks.add_task(
            process_document,
            document.id,
            new_version.id,
            new_version.version_number,
            str(final_path),
        )

        return {
            "id": new_version.id,
            "document_id": document.id,
            "version_number": new_version.version_number,
            "original_filename": new_version.original_filename,
            "file_size": new_version.file_size,
            "uploaded_by": new_version.uploaded_by,
            "uploader_name": current_user.full_name,
            "uploader_email": current_user.email,
            "created_at": new_version.created_at,
            "extraction_status": new_version.extraction_status,
        }

    except Exception:
        db.rollback()

        temporary_path.unlink(missing_ok=True)
        final_path.unlink(missing_ok=True)

        raise

    finally:
        file.file.close()

@router.get(
    "/{document_id}/versions",
    response_model=list[DocumentVersionResponse],
)
def get_document_versions(
    document_id: int,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    # Find the requested document
    document = db.get(Document, document_id)

    if document is None or document.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )


        # Identify the user's role
    user_role = get_user_role_name(current_user, db)

    # Admin can view all version histories
    # Public document versions can be viewed by all authorized users
    if user_role != "admin" and document.visibility != "public":

        # Private documents require department assignment
        if current_user.department_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is not assigned to a department",
            )

        # Private documents are restricted to their own department
        if document.department_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to view this document's versions",
            )
        # Retrieve version history
    versions = db.scalars(
        select(DocumentVersion)
        .where(DocumentVersion.document_id == document_id)
        .order_by(DocumentVersion.version_number.desc())
    ).all()

    # Attach uploader information to each version
    result = []

    for version in versions:
        uploader = db.get(User, version.uploaded_by)

        result.append(
            {
                "id": version.id,
                "document_id": version.document_id,
                "version_number": version.version_number,
                "original_filename": version.original_filename,
                "file_size": version.file_size,
                "uploaded_by": version.uploaded_by,
                "uploader_name": uploader.full_name if uploader else "Unknown User",
                "uploader_email": uploader.email if uploader else "Unavailable",
                "created_at": version.created_at,
                "extraction_status": version.extraction_status,
            }
        )

    return result

@router.post(
    "/{document_id}/versions/{version_id}/restore",
    response_model=DocumentVersionResponse,
)
def restore_document_version(
    document_id: int,
    version_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(
        require_permission("document_update")
    ),
    db: Session = Depends(get_db),
):
    # Lock the document row
    document = db.scalar(
        select(Document)
        .where(Document.id == document_id)
        .with_for_update()
    )

    if document is None or document.deleted_at is not None:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    # Check department authorization
    user_role = get_user_role_name(current_user, db)

    if user_role != "admin":
        if current_user.department_id is None:
            raise HTTPException(
                status_code=403,
                detail="Your account is not assigned to a department",
            )

        if document.department_id != current_user.department_id:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to restore this document",
            )

    # Find the selected historical version
    selected_version = db.scalar(
        select(DocumentVersion).where(
            DocumentVersion.id == version_id,
            DocumentVersion.document_id == document_id,
        )
    )

    if selected_version is None:
        raise HTTPException(
            status_code=404,
            detail="Document version not found",
        )

    # Verify original version file
    source_path = (
        STORAGE_DIR / selected_version.stored_filename
    ).resolve()

    if source_path.parent != STORAGE_DIR.resolve():
        raise HTTPException(
            status_code=400,
            detail="Invalid document storage path",
        )

    if not source_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Version file not found in storage",
        )

    # Generate a new unique filename
    extension = Path(
        selected_version.original_filename
    ).suffix.lower()

    new_stored_filename = f"{uuid.uuid4().hex}{extension}"

    new_path = STORAGE_DIR / new_stored_filename


    try:
        # Copy old version into a new physical file
        shutil.copy2(source_path, new_path)

        # Calculate next version number
        next_version = document.current_version + 1

        # Create a new version record
        restored_version = DocumentVersion(
            document_id=document.id,
            version_number=next_version,
            original_filename=selected_version.original_filename,
            stored_filename=new_stored_filename,
            storage_path=str(new_path),
            content_type=selected_version.content_type,
            file_size=selected_version.file_size,
            file_hash=selected_version.file_hash,
            uploaded_by=current_user.id,
            extraction_status="pending",
            embedding_status="pending",
        )

        # Update current document information
        document.original_filename = selected_version.original_filename
        document.stored_filename = new_stored_filename
        document.storage_path = str(new_path)
        document.content_type = selected_version.content_type
        document.file_size = selected_version.file_size
        document.file_hash = selected_version.file_hash
        document.extracted_text = None
        document.extraction_status = "pending"
        document.extraction_error = None
        document.current_version = next_version

        db.add(restored_version)
        db.commit()
        db.refresh(restored_version)

    except Exception:
        db.rollback()
        new_path.unlink(missing_ok=True)
        raise

    # Start document processing after successful commit
    background_tasks.add_task(
        process_document,
        document.id,
        restored_version.id,
        restored_version.version_number,
        str(new_path),
    )

    return  {
        "id": restored_version.id,
        "document_id": document.id,
        "version_number": restored_version.version_number,
        "original_filename": restored_version.original_filename,
        "file_size": restored_version.file_size,
        "uploaded_by": restored_version.uploaded_by,
        "uploader_name": current_user.full_name,
        "uploader_email": current_user.email,
        "created_at": restored_version.created_at,
        "extraction_status": restored_version.extraction_status,
    }

@router.get(
    "/{document_id}/preview",
)
def preview_document(
    document_id: int,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    # Find the requested document
    document = db.get(Document, document_id)

    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )
        # Prevent previewing deleted documents
    if document.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    # Identify the user's role
    user_role = get_user_role_name(current_user, db)

    # Admin can preview all documents
    # Public documents can be previewed by all authorized users
    if user_role != "admin" and document.visibility != "public":

         # Private documents require department assignment
        if current_user.department_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is not assigned to a department",
            )

          # Private documents are restricted to their own department
        if document.department_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to preview this document",
            )

    # Check the document type
    extension = Path(document.original_filename).suffix.lower()

    # Build a safe file path
    file_path = (
        STORAGE_DIR / document.stored_filename
    ).resolve()

    if file_path.parent != STORAGE_DIR.resolve():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid document storage path",
        )

    # Check whether the physical file exists
    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document file not found in storage",
        )

    # PDF preview: return the original PDF for browser viewing
    if extension == ".pdf":
        return FileResponse(
            path=str(file_path),
            media_type="application/pdf",
            content_disposition_type="inline",
        )

    # DOCX preview: display extracted text as HTML
    elif extension == ".docx":

        if not document.extracted_text:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No extracted text is available for preview",
            )

        # Escape document content to prevent HTML injection
        safe_text = escape(document.extracted_text)

        preview_html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>{escape(document.title)}</title>
            <style>
                body {{
                    font-family: Arial, sans-serif;
                    line-height: 1.7;
                    padding: 30px;
                    max-width: 900px;
                    margin: auto;
                    color: #222;
                    background: #ffffff;
                }}

                h2 {{
                    border-bottom: 1px solid #ddd;
                    padding-bottom: 12px;
                }}

                pre {{
                    white-space: pre-wrap;
                    overflow-wrap: break-word;
                    font-family: Arial, sans-serif;
                    font-size: 15px;
                }}
            </style>
        </head>
        <body>
            <h2>{escape(document.title)}</h2>
            <pre>{safe_text}</pre>
        </body>
        </html>
        """

        return HTMLResponse(
            content=preview_html,
            headers={
                "Content-Disposition": "inline",
                "X-Content-Type-Options": "nosniff",
            },
        )

    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported document format",
        )


@router.get(
    "/{document_id}/versions/{version_id}/preview",
)
def preview_document_version(
    document_id: int,
    version_id: int,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    # Find the requested document
    document = db.get(Document, document_id)

    if document is None or document.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    # Identify the user's role
    user_role = get_user_role_name(current_user, db)

    # Admin can preview all documents
    # Public documents can be previewed by all authorized users
    if user_role != "admin" and document.visibility != "public":

        if current_user.department_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is not assigned to a department",
            )

        if document.department_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to preview this document",
            )

    # Find the requested version belonging to this document
    version = db.scalar(
        select(DocumentVersion).where(
            DocumentVersion.id == version_id,
            DocumentVersion.document_id == document_id,
        )
    )

    if version is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document version not found",
        )

    # Check the version file type
    extension = Path(version.original_filename).suffix.lower()

    # Build a safe file path using the version's stored filename
    file_path = (
        STORAGE_DIR / version.stored_filename
    ).resolve()

    if file_path.parent != STORAGE_DIR.resolve():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid document storage path",
        )

    # Check whether the physical file exists
    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document version file not found in storage",
        )

    # PDF preview
    if extension == ".pdf":
        return FileResponse(
            path=str(file_path),
            media_type="application/pdf",
            content_disposition_type="inline",
            headers={"Cache-Control": "no-store"},
        )

    # DOCX preview
    elif extension == ".docx":

        if not version.extracted_text:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No extracted text is available for this version",
            )

        safe_text = escape(version.extracted_text)
        safe_title = escape(
            f"{document.title} - Version {version.version_number}"
        )

        preview_html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>{safe_title}</title>
            <style>
                body {{
                    font-family: Arial, sans-serif;
                    line-height: 1.7;
                    padding: 30px;
                    max-width: 900px;
                    margin: auto;
                    color: #222;
                    background: #ffffff;
                }}

                h2 {{
                    border-bottom: 1px solid #ddd;
                    padding-bottom: 12px;
                }}

                pre {{
                    white-space: pre-wrap;
                    overflow-wrap: break-word;
                    font-family: Arial, sans-serif;
                    font-size: 15px;
                }}
            </style>
        </head>
        <body>
            <h2>{safe_title}</h2>
            <pre>{safe_text}</pre>
        </body>
        </html>
        """

        return HTMLResponse(
            content=preview_html,
            headers={
                "Content-Disposition": "inline",
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "no-store",
            },
        )

    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported document format",
        )


@router.get(
    "/{document_id}/download",
)
def download_document(
    document_id: int,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    # Find the requested document
    document = db.get(Document, document_id)

    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )
        # Prevent downloading deleted documents
    if document.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    # Identify the user's role
    user_role = get_user_role_name(current_user, db)

    # Admin can download all documents
    # Public documents can be downloaded by all authorized users
    if user_role != "admin" and document.visibility != "public":

        # Private documents require department assignment
        if current_user.department_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is not assigned to a department",
            )

        # Private documents are restricted to their own department
        if document.department_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
               detail="You are not authorized to download this document",
            )
    # Build the file path using the stored filename
    file_path = (
        STORAGE_DIR / document.stored_filename
    ).resolve()

    # Ensure the file is inside the private storage directory
    if file_path.parent != STORAGE_DIR.resolve():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid document storage path",
        )

    # Check whether the physical file exists
    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document file not found in storage",
        )

    # Return the original file for downloading
    return FileResponse(
        path=str(file_path),
        media_type=document.content_type,
        filename=document.original_filename,
    )


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_200_OK,
)
def delete_document(
    document_id: int,
    current_user: User = Depends(
        require_permission("document_delete")
    ),
    db: Session = Depends(get_db),
):
    # Find the requested document
    document = db.get(Document, document_id)

    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    # Prevent deleting an already deleted document
    if document.deleted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )

    # Identify the user's role
    user_role = get_user_role_name(current_user, db)

    # Admin can delete documents from all departments
    if user_role != "admin":

        # Check department assignment
        if current_user.department_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account is not assigned to a department",
            )

        # Prevent deleting another department's document
        if document.department_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to delete this document",
            )

    # Mark the document as deleted
        # Mark the document as deleted
    from datetime import datetime, timezone

    document.deleted_at = datetime.now(timezone.utc)

    try:
        db.commit()

    except Exception as error:
        db.rollback()

        print("DELETE DOCUMENT ERROR:")
        print(type(error).__name__)
        print(str(error))
        traceback.print_exc()

        raise

    return {
        "message": "Document deleted successfully",
        "document_id": document.id,
        "deleted_at": document.deleted_at,
    }



@router.get("/search" )
def search_documents(
    q: str = Query(
        ...,
        min_length=1,
        max_length=200,
        description="Search by title, filename, or document content",
    ),
    page_size: int = Query(
        default=20,
        ge=1,
        le=50,
        description="Number of documents to return",
    ),
    offset: int = Query(
        default=0,
        ge=0,
        description="Number of matching documents to skip",
    ),
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    # Remove unnecessary spaces
    search_term = q.strip()

    if not search_term:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Search query cannot be empty",
        )

    # Escape SQL LIKE wildcard characters
    escaped_term = (
        search_term
        .replace("\\", "\\\\")
        .replace("%", "\\%")
        .replace("_", "\\_")
    )

    # PostgreSQL search configurations
    english_config = literal_column("'english'::regconfig")
    simple_config = literal_column("'simple'::regconfig")

    # English search: handles normal English words
    english_query = func.plainto_tsquery(
        english_config,
        search_term,
    )

    english_vector = func.to_tsvector(
        english_config,
        func.coalesce(Document.title, "")
        + " "
        + func.coalesce(Document.original_filename, "")
        + " "
        + func.coalesce(Document.extracted_text, ""),
    )

    # Simple search: preserves acronyms like IT, HR, AI, PDF
    simple_query = func.plainto_tsquery(
        simple_config,
        search_term,
    )

    simple_vector = func.to_tsvector(
        simple_config,
        func.coalesce(Document.title, "")
        + " "
        + func.coalesce(Document.original_filename, "")
        + " "
        + func.coalesce(Document.extracted_text, ""),
    )

    # Match using either English or Simple configuration
    search_condition = or_(
        english_vector.op("@@")(english_query),
        simple_vector.op("@@")(simple_query),
    )

    # Calculate combined relevance score
    search_rank = (
        func.ts_rank(english_vector, english_query)
        + func.ts_rank(simple_vector, simple_query)
    )

    search_pattern = f"%{escaped_term}%"

    # Start building the search query
    statement = select(Document).where(
        Document.deleted_at.is_(None)
    )

    # Identify user's role
    user_role = get_user_role_name(current_user, db)

    # Apply department authorization inside SQL query
    if user_role == "admin":
        # Admin can search all departments
        pass
    else:
        # Users can search public documents
        # and private documents from their own department
        statement = statement.where(
            or_(
                Document.visibility == "public",
                Document.department_id == current_user.department_id,
            )
        )

       # Match documents using PostgreSQL Full-Text Search
    statement = statement.where(search_condition)

    # Show most relevant documents first
    statement = statement.order_by(
    search_rank.desc(),
    Document.created_at.desc(),
    Document.id.desc(),
    )
    # Fetch one extra document to check if more results exist
    statement = statement.offset(offset).limit(page_size + 1)

    results = db.scalars(statement).all()

    # Determine whether another batch is available
    has_more = len(results) > page_size

    # Return only the requested number of documents
    documents = results[:page_size]

    return {
        "items": documents,
        "has_more": has_more,
    }

@router.get("/search/chunks")
def search_document_chunks(
    q: str = Query(
        ...,
        min_length=1,
        max_length=200,
        description="Search inside document chunks",
    ),
    page_size: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    search_term = q.strip()

    if not search_term:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Search query cannot be empty",
        )

    # PostgreSQL English search configuration
    english_config = literal_column("'english'::regconfig")
    simple_config = literal_column("'simple'::regconfig")

    # English search: handles normal English words
    english_query = func.plainto_tsquery(
        english_config,
        search_term,
    )
    english_vector = func.to_tsvector(
        english_config,
        func.coalesce(DocumentChunk.content, ""),
    )

    # Simple search: preserves acronyms like IT, HR, AI, PDF
    simple_query = func.plainto_tsquery(
        simple_config,
        search_term,
    )

    simple_vector = func.to_tsvector(
        simple_config,
        func.coalesce(DocumentChunk.content, ""),
    )
     # Match either English or Simple search
    search_condition = or_(
        english_vector.op("@@")(english_query),
        simple_vector.op("@@")(simple_query),
    )


    # Calculate relevance score
    search_rank = (
        func.ts_rank(english_vector, english_query)
        + func.ts_rank(simple_vector, simple_query)
    )
    # Join Chunk -> Version -> Document
    statement = (
        select(
            DocumentChunk.id.label("chunk_id"),
            Document.id.label("document_id"),
            Document.title.label("document_title"),
            DocumentVersion.id.label("version_id"),
            DocumentVersion.version_number.label("version_number"),
            DocumentChunk.chunk_index.label("chunk_index"),
            DocumentChunk.content.label("content"),
            search_rank.label("relevance"),
        )
        .join(
            DocumentVersion,
            DocumentChunk.document_version_id == DocumentVersion.id,
        )
        .join(
            Document,
            DocumentVersion.document_id == Document.id,
        )
        .where(
            Document.deleted_at.is_(None),
            Document.extraction_status == "completed",
            DocumentVersion.extraction_status == "completed",
            Document.current_version == DocumentVersion.version_number,
            search_condition,
        )
    )

    # Apply user permissions
    user_role = get_user_role_name(current_user, db)

    if user_role != "admin":
        statement = statement.where(
            or_(
                Document.visibility == "public",
                Document.department_id == current_user.department_id,
            )
        )

    # Sort by relevance
    statement = statement.order_by(
        search_rank.desc(),
        Document.created_at.desc(),
        Document.id.desc(),
        DocumentChunk.chunk_index.asc(),
    )

    # Pagination
    statement = statement.offset(offset).limit(page_size + 1)

    results = db.execute(statement).mappings().all()

    has_more = len(results) > page_size

    items = [
        dict(row)
        for row in results[:page_size]
    ]

    return {
        "items": items,
        "has_more": has_more,
    }

@router.get(
    "/",
    response_model=list[DocumentResponse],
)
def get_documents(
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    user_role = get_user_role_name(current_user, db)

    # Admin can access documents from all departments
    if user_role == "admin":
       documents = db.scalars(
    select(Document)
    .where(Document.deleted_at.is_(None))
    .order_by(Document.created_at.desc())
    ).all()
    else:
        # Non-admin users can access public documents
        # and private documents from their own department

        document_query = select(Document).where(
            Document.deleted_at.is_(None),
            or_(
                Document.visibility == "public",
                Document.department_id == current_user.department_id,
            ),
        )

        documents = db.scalars(
            document_query.order_by(Document.created_at.desc())
        ).all()

    return documents
