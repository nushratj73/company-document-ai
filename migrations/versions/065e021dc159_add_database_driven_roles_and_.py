
"""Add database-driven roles and permissions.

Revision ID: 065e021dc159
Revises: 828cc3c3037d
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "065e021dc159"
down_revision: Union[str, Sequence[str], None] = "828cc3c3037d"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Create permissions table
    op.create_table(
        "permissions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False, unique=True),
        sa.Column("description", sa.Text(), nullable=True),
    )
    op.create_index("ix_permissions_id", "permissions", ["id"])

    # Create roles table
    op.create_table(
        "roles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False, unique=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "is_system",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_roles_id", "roles", ["id"])

    # Create role-permission relationship table
    op.create_table(
        "role_permissions",
        sa.Column(
            "role_id",
            sa.Integer(),
            sa.ForeignKey("roles.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "permission_id",
            sa.Integer(),
            sa.ForeignKey("permissions.id", ondelete="CASCADE"),
            primary_key=True,
        ),
    )

    # Insert existing system permissions
    permissions = [
        ("user_manage", "Manage company users"),
        ("document_create", "Create documents"),
        ("document_read", "Read authorized documents"),
        ("document_update", "Update documents"),
        ("document_delete", "Delete documents"),
        ("role_manage", "Manage roles and permissions"),
    ]

    for name, description in permissions:
        op.execute(
            sa.text(
                """
                INSERT INTO permissions (name, description)
                VALUES (:name, :description)
                """
            ).bindparams(name=name, description=description)
        )

    # Create the three existing system roles
    roles = [
        ("admin", "System administrator"),
        ("manager", "Department manager"),
        ("employee", "Standard employee"),
    ]

    for name, description in roles:
        op.execute(
            sa.text(
                """
                INSERT INTO roles (name, description, is_system)
                VALUES (:name, :description, TRUE)
                """
            ).bindparams(name=name, description=description)
        )

    # Assign permissions to the existing roles
    role_permission_map = {
        "admin": [
            "user_manage",
            "document_create",
            "document_read",
            "document_update",
            "document_delete",
            "role_manage",
        ],
        "manager": [
            "document_create",
            "document_read",
            "document_update",
            "document_delete",
        ],
        "employee": [
            "document_read",
        ],
    }

    for role_name, permission_names in role_permission_map.items():
        for permission_name in permission_names:
            op.execute(
                sa.text(
                    """
                    INSERT INTO role_permissions (role_id, permission_id)
                    SELECT roles.id, permissions.id
                    FROM roles, permissions
                    WHERE roles.name = :role_name
                    AND permissions.name = :permission_name
                    """
                ).bindparams(
                    role_name=role_name,
                    permission_name=permission_name,
                )
            )

    # Add role_id to existing users
    op.add_column(
        "users",
        sa.Column("role_id", sa.Integer(), nullable=True),
    )
    op.create_index("ix_users_role_id", "users", ["role_id"])

    # Connect existing users to their corresponding roles
    op.execute(
        """
        UPDATE users
        SET role_id = roles.id
        FROM roles
        WHERE users.role = roles.name
        """
    )

    # Add the named foreign key
    op.create_foreign_key(
        "fk_users_role_id_roles",
        "users",
        "roles",
        ["role_id"],
        ["id"],
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_users_role_id_roles",
        "users",
        type_="foreignkey",
    )

    op.drop_index("ix_users_role_id", table_name="users")
    op.drop_column("users", "role_id")

    op.drop_table("role_permissions")

    op.drop_index("ix_roles_id", table_name="roles")
    op.drop_table("roles")

    op.drop_index("ix_permissions_id", table_name="permissions")
    op.drop_table("permissions")
