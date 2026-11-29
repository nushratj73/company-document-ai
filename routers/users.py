
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import get_db
from dependencies import require_permission

from models.user import User
from models.role import Role
from models.department import Department
from models.password_reset import PasswordResetToken

from schemas.user import (
    UserResponse,
    AdminUserCreate,
    UserRoleUpdate,
    UserDepartmentUpdate,
    UserStatusUpdate,
)

from security import hash_password


router = APIRouter(
    prefix="/users",
    tags=["User Management"]
)


# --------------------------------------------------
# Helper: Check whether current user is Admin
# --------------------------------------------------

def ensure_admin(current_user: User, db: Session):
    current_role = db.get(Role, current_user.role_id)

    if not current_role or current_role.name.lower() != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Admin can manage user departments"
        )


# --------------------------------------------------
# 1. Get all users
# --------------------------------------------------

@router.get("/", response_model=list[UserResponse])
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("user_manage")
    ),
):
    users = db.scalars(
        select(User).order_by(User.id)
    ).all()

    return users


# --------------------------------------------------
# 2. Create a new user
# --------------------------------------------------

@router.post(
    "/",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED
)
def create_user(
    user_data: AdminUserCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("user_manage")
    ),
):

    # Check whether email already exists
    existing_user = db.scalar(
        select(User).where(
            User.email == str(user_data.email)
        )
    )

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already exists"
        )

    # Find selected role
    selected_role = db.get(
        Role,
        user_data.role_id
    )

    if not selected_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected role not found"
        )

    # Only Admin can create users through this endpoint
    ensure_admin(current_user, db)

    # Non-admin users must have a department
    if (
        selected_role.name.lower() != "admin"
        and user_data.department_id is None
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Department is required for non-admin users"
        )

    # Validate department if provided
    if user_data.department_id is not None:

        selected_department = db.get(
            Department,
            user_data.department_id
        )

        if not selected_department:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected department not found"
            )

    # Create user
    new_user = User(
        email=str(user_data.email),
        full_name=user_data.full_name,
        hashed_password=hash_password(
            user_data.password
        ),
        role=selected_role.name,
        role_id=selected_role.id,
        department_id=user_data.department_id,
        is_active=True,
    )

    db.add(new_user)

    try:
        db.commit()
        db.refresh(new_user)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Could not create user. Email may already exist."
        )

    return new_user


# --------------------------------------------------
# 3. Update user's role
# --------------------------------------------------

@router.patch(
    "/{user_id}/role",
    response_model=UserResponse
)
def update_user_role(
    user_id: int,
    role_data: UserRoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("user_manage")
    ),
):

    # Find user
    user = db.get(User, user_id)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Find selected role
    selected_role = db.get(
        Role,
        role_data.role_id
    )

    if not selected_role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected role not found"
        )
        # Only Admin can assign or change user roles
    ensure_admin(current_user, db)

    # A non-admin user must have a department
    if (
        selected_role.name.lower() != "admin"
        and user.department_id is None
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Assign a department before changing this user to a non-admin role"
        )

    # Update role
    user.role = selected_role.name
    user.role_id = selected_role.id

    db.commit()
    db.refresh(user)

    return user


# --------------------------------------------------
# 4. Update user's department
# Only Admin can perform this operation
# --------------------------------------------------

@router.patch(
    "/{user_id}/department",
    response_model=UserResponse
)
def update_user_department(
    user_id: int,
    department_data: UserDepartmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("user_manage")
    ),
):

    # Only Admin can manage departments
    ensure_admin(current_user, db)

    # Find user
    user = db.get(User, user_id)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Non-admin users cannot have an empty department
    if (
        user.role.lower() != "admin"
        and department_data.department_id is None
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Department cannot be empty for non-admin users"
        )

    # Validate selected department
    if department_data.department_id is not None:

        department = db.get(
            Department,
            department_data.department_id
        )

        if not department:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected department not found"
            )

    # Update department
    user.department_id = department_data.department_id

    db.commit()
    db.refresh(user)

    return user


# --------------------------------------------------
# 5. Activate / Deactivate user
# --------------------------------------------------

@router.patch(
    "/{user_id}/status",
    response_model=UserResponse
)
def update_user_status(
    user_id: int,
    status_data: UserStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("user_manage")
    ),
):

    # Find user
    user = db.get(User, user_id)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Prevent Admin from deactivating their own account
    if (
        user.id == current_user.id
        and status_data.is_active is False
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot deactivate your own account"
        )

    user.is_active = status_data.is_active

    db.commit()
    db.refresh(user)

    return user


# --------------------------------------------------
# 6. Check user deletion information
# --------------------------------------------------

@router.get("/{user_id}/deletion-check")
def check_user_deletion(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("user_manage")
    ),
):

    # Find user
    user = db.get(User, user_id)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Count password reset records
    reset_count = db.scalar(
        select(func.count())
        .select_from(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user_id
        )
    )

    return {
        "user_id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "password_reset_records": reset_count,
        "requires_confirmation": reset_count > 0
    }


# --------------------------------------------------
# 7. Permanently delete user
# --------------------------------------------------

@router.delete("/{user_id}")
def delete_user(
    user_id: int,
    confirm: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("user_manage")
    ),
):

    # Find user
    user = db.get(User, user_id)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Prevent deleting own account
    if user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own account"
        )

    # Count password reset records
    reset_count = db.scalar(
        select(func.count())
        .select_from(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user_id
        )
    )

    # Require confirmation if reset records exist
    if reset_count > 0 and not confirm:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "message": "This user has password reset records. Confirm deletion to continue.",
                "password_reset_records": reset_count,
                "requires_confirmation": True
            }
        )

    # Prevent deleting the last active Admin
    user_role = db.get(Role, user.role_id)

    if user_role and user_role.name.lower() == "admin":

        active_admin_count = db.scalar(
            select(func.count())
            .select_from(User)
            .join(Role, User.role_id == Role.id)
            .where(
                Role.name.ilike("admin"),
                User.is_active.is_(True)
            )
        )

        if user.is_active and active_admin_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot delete the last active Admin"
            )

    # Delete user
    try:
        db.delete(user)
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete this user because related records exist"
        )

    return {
        "message": "User deleted successfully",
        "user_id": user_id,
        "password_reset_records_deleted": reset_count
    }
