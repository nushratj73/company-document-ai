
from datetime import datetime

from typing import Literal

from pydantic import BaseModel, Field


# Data required when creating a new message
class MessageCreate(BaseModel):
    role: Literal["user", "assistant"]

    content: str = Field(
        min_length=1,
        max_length=50000,
    )


# Data returned when a message is retrieved
class MessageResponse(BaseModel):
    id: int
    conversation_id: int
    role: str
    content: str
    created_at: datetime

    model_config = {
        "from_attributes": True
    }
