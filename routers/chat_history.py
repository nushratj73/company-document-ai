
from datetime import datetime

from fastapi import APIRouter, Depends, Query
from fastapi import HTTPException

from sqlalchemy.orm import Session

from database import get_db
from dependencies import require_permission

from models.user import User
from models.conversation import Conversation
from models.message import Message

from schemas.message import MessageCreate, MessageResponse
from schemas.conversation import (
    ConversationCreate,
    ConversationResponse,
    ConversationUpdate,
)


router = APIRouter(
    prefix="/ai-assistant/conversations",
    tags=["AI Chat History"],
)


def save_assistant_message(
    db: Session,
    conversation: Conversation,
    content: str,
):
    message = Message(
        conversation_id=conversation.id,
        role="assistant",
        content=content,
    )

    conversation.updated_at = datetime.utcnow()

    db.add(message)
    db.commit()
    db.refresh(message)

    return message

# Create a new conversation
@router.post(
    "/",
    response_model=ConversationResponse,
)
def create_conversation(
    request: ConversationCreate,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    conversation = Conversation(
        user_id=current_user.id,
        title=request.title,
    )

    db.add(conversation)
    db.commit()
    db.refresh(conversation)

    return conversation


# Get conversations belonging to the current user
@router.get(
    "/",
    response_model=list[ConversationResponse],
)
def get_conversations(
    limit: int = Query(default=15, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    conversations = (
        db.query(Conversation)
        .filter(
            Conversation.user_id == current_user.id
        )
        .order_by(
            Conversation.is_pinned.desc(),
            Conversation.updated_at.desc()
        )
        .offset(offset)
        .limit(limit)
        .all()
    )

    return conversations


# Get messages from a conversation owned by the current user
@router.get(
    "/{conversation_id}/messages",
    response_model=list[MessageResponse],
)
def get_conversation_messages(
    conversation_id: int,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    messages = (
        db.query(Message)
        .filter(
            Message.conversation_id == conversation_id
        )
        .order_by(Message.created_at.asc())
        .all()
    )

    return messages


@router.patch(
    "/{conversation_id}",
    response_model=ConversationResponse,
)
def rename_conversation(
    conversation_id: int,
    request: ConversationUpdate,
    current_user: User = Depends(require_permission("document_read")),
    db: Session = Depends(get_db),
):
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    conversation.title = request.title
    conversation.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(conversation)

    return conversation

# Pin or unpin a conversation
@router.patch(
    "/{conversation_id}/pin",
    response_model=ConversationResponse,
)
def toggle_pin_conversation(
    conversation_id: int,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    old_updated_at = conversation.updated_at
    new_pin_status = not conversation.is_pinned
    
    db.query(Conversation).filter(
        Conversation.id == conversation_id,
        Conversation.user_id == current_user.id,
    ).update(
        {
            Conversation.is_pinned: new_pin_status,
            Conversation.updated_at: old_updated_at,
        },
        synchronize_session=False,
    )

    db.commit()
    db.refresh(conversation)

    return conversation



@router.delete("/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    current_user: User = Depends(require_permission("document_read")),
    db: Session = Depends(get_db),
):
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    db.delete(conversation)
    db.commit()

    return {
        "message": "Conversation deleted successfully"
    }


# Save a user message in a conversation
@router.post(
    "/{conversation_id}/messages",
    response_model=MessageResponse,
)
def create_user_message(
    conversation_id: int,
    request: MessageCreate,
    current_user: User = Depends(
        require_permission("document_read")
    ),
    db: Session = Depends(get_db),
):
    conversation = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    if request.role != "user":
        raise HTTPException(
            status_code=400,
            detail="Only user messages can be submitted through this endpoint",
        )

    message = Message(
        conversation_id=conversation_id,
        role="user",
        content=request.content,
    )

    conversation.updated_at = datetime.utcnow()

    db.add(message)
    db.commit()
    db.refresh(message)

    return message
