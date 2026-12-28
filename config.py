
import os
from dotenv import load_dotenv

# ========================================
# LOAD ENVIRONMENT VARIABLES
# ========================================

load_dotenv()


def get_required_env(name):
    """Get an environment variable or raise a clear error."""

    value = os.getenv(name)

    if not value or not value.strip():
        raise ValueError(
            f"Missing required environment variable: {name}"
        )

    return value.strip()


# ========================================
# FLASK CONFIGURATION
# ========================================

SECRET_KEY = get_required_env("SECRET_KEY")


# ========================================
# FIREBASE CONFIGURATION
# ========================================

FIREBASE_PROJECT_ID = get_required_env("FIREBASE_PROJECT_ID")

FIREBASE_WEB_API_KEY = get_required_env("FIREBASE_WEB_API_KEY")


# ========================================
# AUTHORIZED ADMIN EMAILS
# ========================================

ADMIN_EMAILS = {
    get_required_env(f"ADMIN_{i}_EMAIL").lower()
    for i in range(1, 5)
}


# ========================================
# VALIDATE ADMIN CONFIGURATION
# ========================================

if len(ADMIN_EMAILS) != 4:
    raise ValueError(
        "Exactly four unique admin emails must be configured."
    )

for email in ADMIN_EMAILS:
    if "@" not in email:
        raise ValueError(
            f"Invalid administrator email configuration: {email}"
        )


# ========================================
# CLOUDINARY CONFIGURATION
# ========================================

CLOUDINARY_CLOUD_NAME = get_required_env("CLOUDINARY_CLOUD_NAME")
CLOUDINARY_API_KEY = get_required_env("CLOUDINARY_API_KEY")
CLOUDINARY_API_SECRET = get_required_env("CLOUDINARY_API_SECRET")
