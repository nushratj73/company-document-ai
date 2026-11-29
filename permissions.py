from enum import Enum

class UserRole(str, Enum):
    ADMIN = "admin"
    MANAGER = "manager"
    EMPLOYEE = "employee"

ROLE_PERMISSIONS = {
    UserRole.ADMIN: {
        "user_manage",
        "document_create",
        "document_read",
        "document_update",
        "document_delete",
    },
    UserRole.MANAGER: {
        "document_create",
        "document_read",
        "document_update",
        "document_delete",
    },
    UserRole.EMPLOYEE: {
        "document_read",
    },
}

def has_permission(role: UserRole, permission: str) -> bool:
    """
    Check whether a role has a specific permission.
    """
    return permission in ROLE_PERMISSIONS.get(role, set())