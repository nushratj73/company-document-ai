
import logging

logger = logging.getLogger(__name__)

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database import get_db
from dependencies import require_permission
from models.user import User

from services.vector_service import search_authorized_chunks
from services.answer_generation_service import generate_grounded_answer

from models.conversation import Conversation
from routers.chat_history import save_assistant_message

router = APIRouter(
    prefix="/ai-assistant",
    tags=["AI Assistant"],
)


class RetrieveQuestion(BaseModel):
    question: str = Field(
        min_length=1,
        max_length=2000,
    )

    limit: int = Field(
        default=5,
        ge=1,
        le=20,
    )


class AssistantQuestion(BaseModel):
    question: str = Field(
        min_length=1,
        max_length=2000,
    )

    limit: int = Field(
        default=5,
        ge=1,
        le=20,
    )

    conversation_id: int = Field(
        gt=0,
    )


@router.post("/retrieve")
def retrieve_document_context(
   request: RetrieveQuestion,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    """
    Retrieve relevant and authorized document chunks
    for the AI Assistant.
    """

    try:
        results = search_authorized_chunks(
            db=db,
            current_user=current_user,
            query=request.question,
            limit=request.limit,
        )

        return {
            "question": request.question,
            "total_results": len(results),
            "results": results,
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve relevant documents",
        )


@router.post("/ask")
def ask_ai_assistant(
    request: AssistantQuestion,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    """
    Retrieve authorized document context
    and generate a grounded AI answer with citations.
    """

    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == request.conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )


    try:
        # Step 1: Retrieve authorized document chunks.
        print(
            "STEP 1: Starting document retrieval...",
            flush=True,
        )

        retrieved_chunks = search_authorized_chunks(
            db=db,
            current_user=current_user,
            query=request.question,
            limit=request.limit,
        )

        print(
            f"STEP 2: Retrieved {len(retrieved_chunks)} chunks.",
            flush=True,
        )

        # Step 2: Generate answer using retrieved context.
        print(
            "STEP 3: Sending context to Gemini...",
            flush=True,
        )

        result = generate_grounded_answer(
            question=request.question,
            retrieved_chunks=retrieved_chunks,
        )

        print(
            "STEP 4: Gemini answer generated successfully.",
            flush=True,
        )


        # Step 3 : Save Gemini's answer in chat history.
        save_assistant_message(
            db=db,
            conversation=conversation,
            content=result["answer"],
        )


        # Step 4: Return answer and source citations.
        return {
            "question": request.question,
            "total_results": len(retrieved_chunks),
            "answer": result["answer"],
            "sources": result["sources"],
        }

   
    except HTTPException:
        raise

    except Exception:
        logger.exception("AI Assistant answer generation failed")
        raise HTTPException(
            status_code=500,
            detail="Unable to generate AI answer"
        )
