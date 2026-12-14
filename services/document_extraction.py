import io
import os
import re
from pathlib import Path

import pymupdf as fitz
import pytesseract

from dotenv import load_dotenv
from docx import Document as DocxDocument
from PIL import Image

load_dotenv()

# Configure Tesseract OCR executable path
pytesseract.pytesseract.tesseract_cmd =os.getenv(
    "TESSERACT_CMD",
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)

def extract_pdf_text(file_path: str) -> str:
    """Extract native text and image text from PDF."""

    extracted_pages = []

    with fitz.open(file_path) as pdf:
        for page in pdf:

            # First, extract selectable PDF text
            native_text = page.get_text("text").strip()

            if native_text:
                # Extract text from embedded images using OCR
                image_text = extract_pdf_embedded_images_text(page)

                # Combine native text and image text
                page_text = "\n".join(
                    text for text in [native_text, image_text] if text
                )

            else:
                # If the page has no selectable text,
                # use full-page OCR for scanned pages
                page_text = extract_pdf_page_with_ocr(page)

            if page_text:
                extracted_pages.append(page_text)

    return "\n".join(extracted_pages).strip()

def extract_pdf_embedded_images_text(page) -> str:
    """
    Extract text from embedded images inside a PDF page using OCR.
    """

    extracted_image_texts = []

    images = page.get_images(full=True)

    for image_info in images:
        xref = image_info[0]

        image_data = page.parent.extract_image(xref)
        image_bytes = image_data["image"]

        image = Image.open(
            io.BytesIO(image_bytes)
        ).convert("RGB")

        image_text = pytesseract.image_to_string(
            image,
            lang="eng"
        ).strip()

        if image_text:
            extracted_image_texts.append(image_text)

    return "\n".join(extracted_image_texts)

def extract_pdf_page_with_ocr(page) -> str:
    """
    Extract text from a single PDF page using Tesseract OCR.
    """

    # Convert PDF page into an image
    pix = page.get_pixmap(
        matrix=fitz.Matrix(2, 2),
        alpha=False
    )

    # Convert image data into a Pillow image
    image = Image.frombytes(
        "RGB",
        [pix.width, pix.height],
        pix.samples
    )

    # Recognize text using Tesseract
    page_text = pytesseract.image_to_string(
        image,
        lang="eng"
    )

    return page_text.strip()


def clean_extracted_text(text: str) -> str:
    """
    Clean extracted document text by removing
    unnecessary whitespace and formatting noise.
    """

    if not text:
        return ""

    # Replace Windows and old Mac line endings
    text = text.replace("\r\n", "\n").replace("\r", "\n")

    # Replace multiple spaces and tabs with a single space
    text = re.sub(r"[ \t]+", " ", text)

    # Remove unnecessary spaces around line breaks
    text = re.sub(r" *\n *", "\n", text)

    # Reduce excessive blank lines to a maximum of two
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip()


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
    """Extract and clean text based on file extension."""

    extension = Path(file_path).suffix.lower()

    if extension == ".pdf":
        extracted_text = extract_pdf_text(file_path)

    elif extension == ".docx":
        extracted_text = extract_docx_text(file_path)

    else:
        raise ValueError("Unsupported document format")

    return clean_extracted_text(extracted_text)
