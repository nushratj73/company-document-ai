import hashlib
import secrets
import os
from dotenv import load_dotenv
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
from models.password_reset import PasswordResetToken
from models.user import User
from schemas.password import (
    ForgotPasswordRequest,
    ResetPasswordRequest,
    ChangePasswordRequest,
)

from routers.auth import get_current_user
from security import verify_password, hash_password

from services.email import send_email

# Load environment variables from .env
load_dotenv()

# Load the frontend base URL from environment variables
FRONTEND_BASE_URL = os.getenv(
    "FRONTEND_BASE_URL",
    "http://localhost:8000"
).rstrip("/")

router = APIRouter(
    prefix="/auth",
    tags=["Password Recovery"],
)

# Password reset tokens expire after 15 minutes
RESET_TOKEN_EXPIRE_MINUTES = 15

# Generate a secure password-reset token and its SHA-256 hash
def generate_reset_token() -> tuple[str, str]:
    token = secrets.token_urlsafe(32)

    token_hash = hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()

    return token, token_hash


def get_reset_token_expiry() -> datetime:
    return datetime.now(timezone.utc) + timedelta(
        minutes=RESET_TOKEN_EXPIRE_MINUTES
    )

# Build the password-reset email

# Build the password-reset email
def build_reset_email(token: str) -> tuple[str, str]:
    reset_link = (
        f"{FRONTEND_BASE_URL}/reset-password"
        f"?token={token}"
    )

    subject = "Company Document AI - Password Reset"

    body = (
        "Hello,\n\n"
        "We received a request to reset your password.\n\n"
        "Use the following link to reset your password:\n"
        f"{reset_link}\n\n"
        "This link expires in 15 minutes.\n\n"
        "If you did not request this, you can ignore this email.\n\n"
        "Company Document AI Team"
    )

    return subject, body


    # Save a password-reset token in the database
# Build the password-reset email
def build_reset_email(token: str) -> tuple[str, str]:
    reset_link = (
        f"{FRONTEND_BASE_URL}/reset-password"
        f"?token={token}"
    )

    subject = "Company Document AI - Password Reset"

    body = (
        "Hello,\n\n"
        "We received a request to reset your password.\n\n"
        "Use the following development link to continue:\n"
        f"{reset_link}\n\n"
        "This link expires in 15 minutes.\n\n"
        "If you did not request this, you can ignore this email.\n\n"
        "Company Document AI Team"
    )

    return subject, body


# Save a password-reset token in the database
def save_reset_token(
    db: Session,
    user_id: int,
    token_hash: str,
) -> None:
    reset_token = PasswordResetToken(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=get_reset_token_expiry(),
    )

    db.add(reset_token)
    db.commit()


@router.post("/forgot-password")
async def forgot_password(
    request: ForgotPasswordRequest,
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(
        User.email == request.email
    ).first()

    if user:
        token, token_hash = generate_reset_token()

        save_reset_token(
            db=db,
            user_id=user.id,
            token_hash=token_hash,
        )

        subject, body = build_reset_email(token)

        await send_email(
            recipient=user.email,
            subject=subject,
            body=body,
        )

    return {
        "message": "If an account exists with this email, "
                   "password reset instructions will be sent."
    }
# Reset a user's password using a valid reset token
@router.post("/reset-password")
def reset_password(
    request: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    # Hash the token received from the user
    token_hash = hashlib.sha256(
        request.token.encode("utf-8")
    ).hexdigest()

    # Find the matching reset token
    reset_token = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == token_hash
    ).first()

    # Reject invalid, expired, or previously used tokens
    if (
        not reset_token
        or reset_token.used_at is not None
        or reset_token.expires_at <= datetime.now(timezone.utc)
    ):
        from fastapi import HTTPException

        raise HTTPException(
            status_code=400,
            detail="Invalid or expired password reset token",
        )

    # Find the user associated with this token
    user = db.query(User).filter(
        User.id == reset_token.user_id
    ).first()

    if not user:
        from fastapi import HTTPException

        raise HTTPException(
            status_code=400,
            detail="Invalid password reset request",
        )

      # Hash and save the new password
    user.hashed_password = hash_password(
        request.new_password
    )

    # Invalidate all previously issued access tokens
    user.token_version += 1

    # Mark this token as used
    reset_token.used_at = datetime.now(timezone.utc)

    # Mark all other unused reset tokens as used
    other_tokens = db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.id != reset_token.id,
        PasswordResetToken.used_at.is_(None),
    ).all()

    for other_token in other_tokens:
        other_token.used_at = datetime.now(timezone.utc)

    db.commit()
    return {
        "message": "Password has been reset successfully"
    }
# Change password for the currently logged-in user
@router.post("/change-password")
def change_password(
    request: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Verify the current password
    if not verify_password(
        request.current_password,
        current_user.hashed_password,
    ):
        from fastapi import HTTPException

        raise HTTPException(
            status_code=400,
            detail="Current password is incorrect",
        )

    # Prevent using the same password again
    if request.current_password == request.new_password:
        from fastapi import HTTPException

        raise HTTPException(
            status_code=400,
            detail="New password must be different from the current password",
        )

       # Hash and save the new password
    current_user.hashed_password = hash_password(
        request.new_password
    )

    # Invalidate all previously issued access tokens
    current_user.token_version += 1

    db.commit()

    return {
        "message": "Password changed successfully"
    }