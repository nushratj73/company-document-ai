
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import get_db
from dependencies import require_permission
from models.role import Role, Permission
from models.user import User
from schemas.role import RoleCreate, RoleUpdate, RoleResponse


router = APIRouter(
    prefix="/roles",
    tags=["Role Management"],
)


@router.get(
    "/",
    response_model=list[RoleResponse],
)
def list_roles(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("role_manage")
    ),
):
    roles = db.scalars(
        select(Role).order_by(Role.id)
    ).all()

    return [
        {
            "id": role.id,
            "name": role.name,
            "description": role.description,
            "is_system": role.is_system,
            "permissions": [
                permission.name
                for permission in role.permissions
            ],
        }
        for role in roles
    ]


@router.post(
    "/",
    response_model=RoleResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_role(
    role_data: RoleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("role_manage")
    ),
):
    role_name = role_data.name.strip().lower()

    if not role_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role name cannot be empty",
        )

    existing_role = db.scalar(
        select(Role).where(Role.name == role_name)
    )

    if existing_role:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This role already exists",
        )

    allowed_permissions = {
        "document_create",
        "document_read",
        "document_update",
        "document_delete",
    }

    requested_permissions = set(role_data.permissions)

    if not requested_permissions.issubset(allowed_permissions):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="One or more requested permissions are not allowed",
        )

    permissions = db.scalars(
        select(Permission).where(
            Permission.name.in_(requested_permissions)
        )
    ).all()

    if len(permissions) != len(requested_permissions):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more permissions do not exist",
        )

    new_role = Role(
        name=role_name,
        description=role_data.description,
        is_system=False,
        permissions=permissions,
    )

    try:
        db.add(new_role)
        db.commit()
        db.refresh(new_role)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This role could not be created because of a database conflict",
        )

    return {
        "id": new_role.id,
        "name": new_role.name,
        "description": new_role.description,
        "is_system": new_role.is_system,
        "permissions": [
            permission.name
            for permission in new_role.permissions
        ],
    }


@router.put(
    "/{role_id}",
    response_model=RoleResponse,
)
def update_role(
    role_id: int,
    role_data: RoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("role_manage")
    ),
):
    role = db.get(Role, role_id)

    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Role not found",
        )

    if role.name.strip().lower() == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role cannot be modified",
        )

    allowed_permissions = {
        "document_create",
        "document_read",
        "document_update",
        "document_delete",
    }

    requested_permissions = set(role_data.permissions)

    if not requested_permissions.issubset(allowed_permissions):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="One or more requested permissions are not allowed",
        )

    permissions = db.scalars(
        select(Permission).where(
            Permission.name.in_(requested_permissions)
        )
    ).all()

    if len(permissions) != len(requested_permissions):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more permissions do not exist",
        )

    role.description = role_data.description
    role.permissions = permissions

    try:
        db.commit()
        db.refresh(role)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This role could not be updated because of a database conflict",
        )

    return {
        "id": role.id,
        "name": role.name,
        "description": role.description,
        "is_system": role.is_system,
        "permissions": [
            permission.name
            for permission in role.permissions
        ],
    }


@router.delete(
    "/{role_id}",
    status_code=status.HTTP_200_OK,
)
def delete_role(
    role_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_permission("role_manage")
    ),
):
    role = db.get(Role, role_id)

    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Role not found",
        )

    if role.name.strip().lower() == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role cannot be deleted",
        )

    assigned_user = db.scalar(
        select(User.id).where(
            User.role_id == role_id
        ).limit(1)
    )

    if assigned_user is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This role is assigned to users and cannot be deleted",
        )

    try:
        db.delete(role)
        db.commit()

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This role cannot be deleted because it is still in use",
        )

    return {
        "message": "Custom role deleted successfully"
    }
