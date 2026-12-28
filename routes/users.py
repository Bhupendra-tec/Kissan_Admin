
from flask import Blueprint, render_template, session
from routes.auth import login_required
from firebase import db

from datetime import datetime, timezone


# ========================================
# USERS BLUEPRINT
# ========================================

users_bp = Blueprint("users", __name__)


# ========================================
# FORMAT FIRESTORE TIMESTAMP
# ========================================

def format_timestamp(value):

    if not value:
        return "Not available"

    if isinstance(value, datetime):
        return value.strftime("%d %b %Y")

    return str(value)


# ========================================
# FETCH REGISTERED USERS
# ========================================

def get_registered_users():

    users = []

    try:

        documents = db.collection("users").stream()

        for document in documents:

            data = document.to_dict() or {}

            user = {
                "uid": data.get("uid") or document.id,
                "fullName": data.get("fullName", "Unknown User"),
                "email": data.get("email", "Not available"),
                "phoneNumber": data.get("phoneNumber") or "Not provided",
                "role": data.get("role", "Unknown"),
                "accountStatus": data.get("accountStatus", "Unknown"),
                "kycStatus": data.get("kycStatus", "Not submitted"),
                "createdAt": format_timestamp(data.get("createdAt")),
                "emailVerified": data.get("emailVerified", False),
                "isProfileComplete": data.get("isProfileComplete", False),
                "authProvider": data.get("authProvider", "Unknown"),
                "profileImage": data.get("profileImage"),
                "address": data.get("address", ""),
                "district": data.get("district", ""),
                "province": data.get("province", ""),
                "companyName": data.get("companyName", ""),
            }

            users.append(user)

        users.sort(
            key=lambda user: user["fullName"].lower()
        )

        return users, None

    except Exception:
        # Log the actual error on the server, not in the browser.
        import logging
        logging.exception("Failed to retrieve registered users from Firestore.")

        return [], "Unable to load users from Firebase."


# ========================================
# USERS MANAGEMENT PAGE
# ========================================

@users_bp.route("/users")
@login_required
def index():

    users, error = get_registered_users()

    return render_template(
        "users.html",
        admin_email=session.get("admin_email"),
        users=users,
        total_users=len(users),
        users_error=error
    )
