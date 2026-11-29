
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from dependencies import require_permission
from database import get_db
from models.user import User
from models.role import Role

from schemas.user import (
    UserCreate,
    UserResponse,
    CurrentUserResponse,
    UserLogin,
    TokenResponse,
)

from security import (
    hash_password,
    verify_password,
    create_access_token,
    verify_access_token,
)


# Create the authentication router
router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)

# Extract JWT Bearer tokens from API requests
oauth2_scheme = HTTPBearer()


# Register a new employee
@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED
)
def register_user(
    user_data: UserCreate,
    db: Session = Depends(get_db)
):
    # Check whether the email is already registered
    existing_user = db.scalar(
        select(User).where(User.email == str(user_data.email))
    )

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered"
        )

    # Hash the employee's password
    hashed_password = hash_password(user_data.password)

    # Find the default Employee role in PostgreSQL
    employee_role = db.scalar(
        select(Role).where(Role.name == "employee")
    )

    if not employee_role:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Default employee role is not configured",
        )

    # Create a new user database record
    new_user = User(
        email=str(user_data.email),
        full_name=user_data.full_name,
        hashed_password=hashed_password,
        role="employee",
        role_id=employee_role.id,
        is_active=True
    )

    # Save the new user in PostgreSQL
    try:
        db.add(new_user)
        db.commit()
        db.refresh(new_user)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered"
        )

    return new_user


# Log in an existing employee
@router.post(
    "/login",
    response_model=TokenResponse
)
def login_user(
    user_data: UserLogin,
    db: Session = Depends(get_db)
):
    # Find the employee using their email
    user = db.scalar(
        select(User).where(User.email == str(user_data.email))
    )

    # Reject an unknown email or incorrect password
    if not user or not verify_password(
        user_data.password,
        user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"}
        )

    # Reject inactive employee accounts
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is inactive"
        )

    # Generate an access token for the employee
    access_token = create_access_token(
        user_id=user.id,
        token_version=user.token_version,
    )

    # Return the token to the client
    return {
        "access_token": access_token,
        "token_type": "bearer"
    }


# Get the currently authenticated employee
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
) -> User:
    token = credentials.credentials

    # Verify the access token
    try:
        payload = verify_access_token(token)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"}
        )

    # Extract employee ID and token version
    user_id = payload.get("sub")
    token_version = payload.get("ver")

    if not user_id or token_version is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token"
        )

    # Find the employee in PostgreSQL
    try:
        user = db.get(User, int(user_id))
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token"
        )

    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Employee not found or inactive"
        )

    # Check whether the token version is still current
    if token_version != user.token_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"}
        )

    return user


# Get the profile of the currently authenticated employee
@router.get("/me", response_model=CurrentUserResponse)
def read_current_user(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    role = db.scalar(
        select(Role).where(Role.id == current_user.role_id)
    )

    if not role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User role not found",
        )

    return {
        "id": current_user.id,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role,
        "is_active": current_user.is_active,
        "department_id": current_user.department_id,
        "permissions": [
            permission.name
            for permission in role.permissions
        ],
    }


# Temporary endpoint for testing administrator permissions
@router.get("/admin-test")
def admin_test(
    current_user: User = Depends(require_permission("user_manage"))
):
    return {
        "message": "Admin access granted",
        "user": current_user.email,
    }
