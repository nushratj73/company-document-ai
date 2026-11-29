from pydantic import BaseModel, EmailStr, Field


# Data required when an employee registers
class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=150)
    password: str = Field(min_length=12, max_length=128)


# Data returned when a user is registered or retrieved
class UserResponse(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    department_id: int | None = None

    model_config = {
        "from_attributes": True
    }
    # Data returned for the currently authenticated user
class CurrentUserResponse(UserResponse):
    permissions: list[str] = Field(default_factory=list)


# Data required when an employee logs in
class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


# Data returned after successful login
class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


# Data required when an administrator creates a user
class AdminUserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=150)
    password: str = Field(min_length=12, max_length=128)
    role_id: int = Field(gt=0)
    department_id: int | None = Field(default=None, gt=0)


# Data required when an administrator changes a user's role
class UserRoleUpdate(BaseModel):
    role_id: int = Field(gt=0)


# Data required when an administrator changes a user's department
class UserDepartmentUpdate(BaseModel):
    department_id: int | None


# Data required when an administrator changes account status
class UserStatusUpdate(BaseModel):
    is_active: bool