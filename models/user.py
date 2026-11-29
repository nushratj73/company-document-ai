from sqlalchemy import String, Integer, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True,
    )

    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
        index=True,
    )

    full_name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    hashed_password: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    role: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="employee",
    )

    is_active: Mapped[bool] = mapped_column(
        default=True,
        nullable=False,
    )
    
    token_version: Mapped[int] = mapped_column(
    Integer,
    default=0,
    nullable=False,
    server_default="0",
    )
    department_id: Mapped[int | None] = mapped_column(
    ForeignKey("departments.id", ondelete="SET NULL"),
    nullable=True,
    index=True,
    )
    role_id: Mapped[int | None] = mapped_column(
    ForeignKey(
        "roles.id",
        name="fk_users_role_id_roles",
        ondelete="RESTRICT",
    ),
    nullable=True,
    index=True,
)
