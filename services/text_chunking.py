
import re


def split_text_into_chunks(
    text: str,
    chunk_size: int = 1000,
    chunk_overlap: int = 150,
) -> list[str]:
    """
    Split extracted text into paragraph-aware and
    sentence-aware overlapping chunks.
    """

    if not text or not text.strip():
        return []

    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than 0")

    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError(
            "chunk_overlap must be between 0 and chunk_size"
        )

    # Normalize whitespace
    text = text.strip()

    # Split text into paragraphs
    paragraphs = re.split(r"\n\s*\n", text)

    chunks = []
    current_chunk = ""

    for paragraph in paragraphs:
        paragraph = paragraph.strip()

        if not paragraph:
            continue

        # Split large paragraphs into sentences
        sentences = re.split(r"(?<=[.!?])\s+", paragraph)

        for sentence in sentences:
            sentence = sentence.strip()

            if not sentence:
                continue

            # Handle a sentence larger than chunk_size
            if len(sentence) > chunk_size:
                if current_chunk:
                    chunks.append(current_chunk)
                    current_chunk = ""

                start = 0

                while start < len(sentence):
                    end = min(start + chunk_size, len(sentence))

                    piece = sentence[start:end].strip()

                    if piece:
                        chunks.append(piece)

                    if end == len(sentence):
                        break

                    start = end - chunk_overlap

                continue

            # Add sentence to current chunk
            if not current_chunk:
                current_chunk = sentence

            elif len(current_chunk) + len(sentence) + 1 <= chunk_size:
                current_chunk += " " + sentence

            else:
                chunks.append(current_chunk)

                              # Keep complete sentences for overlap
                previous_sentences = re.split(
                    r"(?<=[.!?])\s+",
                    current_chunk,
                )

                overlap_sentences = []
                overlap_length = 0

                for previous_sentence in reversed(previous_sentences):
                    previous_sentence = previous_sentence.strip()

                    if not previous_sentence:
                        continue

                    required_length = (
                        len(previous_sentence)
                        + (1 if overlap_sentences else 0)
                    )

                    if overlap_length + required_length > chunk_overlap:
                        break

                    overlap_sentences.insert(0, previous_sentence)
                    overlap_length += required_length

                overlap_text = " ".join(overlap_sentences)

                if (
                    overlap_text
                    and len(overlap_text) + 1 + len(sentence) <= chunk_size
                ):
                    current_chunk = overlap_text + " " + sentence
                else:
                    current_chunk = sentence

    if current_chunk:
        chunks.append(current_chunk)

    return chunks
