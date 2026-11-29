
from pydantic import BaseModel, Field


# Data required when creating a role
class RoleCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str | None = None
    permissions: list[str] = Field(default_factory=list)


# Data required when updating a role
class RoleUpdate(BaseModel):
    description: str | None = None
    permissions: list[str] = Field(default_factory=list)


# Data returned when viewing a role

class RoleResponse(BaseModel):
    id: int
    name: str
    description: str | None = None
    is_system: bool
    permissions: list[str] = Field(default_factory=list)

    model_config = {"from_attributes": True}
