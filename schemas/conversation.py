
from datetime import datetime

from pydantic import BaseModel, Field


# Data required when creating a new conversation
class ConversationCreate(BaseModel):
    title: str = Field(
        default="New Chat",
        min_length=1,
        max_length=255,
    )


# Data returned when a conversation is retrieved
class ConversationResponse(BaseModel):
    id: int
    user_id: int
    title: str
    created_at: datetime
    updated_at: datetime
    is_pinned: bool

    model_config = {
        "from_attributes": True
    }


# Data required when updating a conversation title
class ConversationUpdate(BaseModel):
    title: str = Field(
        min_length=1,
        max_length=255,
    )
