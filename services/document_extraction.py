
from pathlib import Path

import fitz
from docx import Document as DocxDocument


def extract_pdf_text(file_path: str) -> str:
    """Extract text from a PDF file."""

    extracted_pages = []

    with fitz.open(file_path) as pdf:
        for page in pdf:
            page_text = page.get_text("text")

            if page_text.strip():
                extracted_pages.append(page_text)

    return "\n".join(extracted_pages).strip()


def extract_docx_text(file_path: str) -> str:
    """Extract text from a DOCX file."""

    document = DocxDocument(file_path)

    extracted_parts = []

    # Extract paragraphs
    for paragraph in document.paragraphs:
        if paragraph.text.strip():
            extracted_parts.append(paragraph.text)

    # Extract table content
    for table in document.tables:
        for row in table.rows:
            row_text = " | ".join(
                cell.text.strip() for cell in row.cells
            )

            if row_text.strip():
                extracted_parts.append(row_text)

    return "\n".join(extracted_parts).strip()


def extract_document_text(file_path: str) -> str:
    """Extract text based on file extension."""

    extension = Path(file_path).suffix.lower()

    if extension == ".pdf":
        return extract_pdf_text(file_path)

    elif extension == ".docx":
        return extract_docx_text(file_path)

    raise ValueError("Unsupported document format")
