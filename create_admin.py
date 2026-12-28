
import os
import sys

from dotenv import load_dotenv
from firebase_admin import auth, firestore

from firebase import db
from config import ADMIN_EMAILS


# ========================================
# LOAD ENVIRONMENT VARIABLES
# ========================================

load_dotenv()


# ========================================
# ADMIN CONFIGURATION
# ========================================

ADMINS = [
    {
        "email": os.getenv("ADMIN_1_EMAIL", "").strip().lower(),
        "password": os.getenv("ADMIN_1_PASSWORD", ""),
        "name": "Admin 1",
    },
    {
        "email": os.getenv("ADMIN_2_EMAIL", "").strip().lower(),
        "password": os.getenv("ADMIN_2_PASSWORD", ""),
        "name": "Admin 2",
    },
    {
        "email": os.getenv("ADMIN_3_EMAIL", "").strip().lower(),
        "password": os.getenv("ADMIN_3_PASSWORD", ""),
        "name": "Admin 3",
    },
    {
        "email": os.getenv("ADMIN_4_EMAIL", "").strip().lower(),
        "password": os.getenv("ADMIN_4_PASSWORD", ""),
        "name": "Admin 4",
    },
]


# ========================================
# VALIDATE ADMIN CONFIGURATION
# ========================================

def validate_admins():

    emails = [admin["email"] for admin in ADMINS]

    if len(ADMINS) != 4 or len(set(emails)) != 4:
        raise ValueError(
            "Exactly four unique admin accounts are required."
        )

    if set(emails) != ADMIN_EMAILS:
        raise ValueError(
            "Admin emails in create_admin.py must match config.py."
        )

    for admin in ADMINS:

        if not admin["email"] or not admin["password"]:
            raise ValueError(
                "Every admin must have an email and password configured."
            )

        if len(admin["password"]) < 12:
            raise ValueError(
                f"Use a password of at least 12 characters for "
                f"{admin['email']}."
            )


# ========================================
# CREATE OR UPDATE ADMIN ACCOUNT
# ========================================

def create_admin(admin):

    email = admin["email"]
    password = admin["password"]

    try:

        # Check whether the Firebase account already exists.
        try:

            user = auth.get_user_by_email(email)

            if user.disabled:
                raise ValueError(
                    f"Account {email} is disabled in Firebase. "
                    "Review it manually before continuing."
                )

            print(f"Existing account found: {email}")
            print("Existing password will not be changed.")

        except auth.UserNotFoundError:

            # Create a new account only when it does not exist.
            user = auth.create_user(
                email=email,
                password=password,
                email_verified=False,
                disabled=False,
            )

            print(f"Created Firebase account: {email}")

        # Assign administrator permission.
        auth.set_custom_user_claims(
            user.uid,
            {"admin": True}
        )

        print(f"Admin permission assigned: {email}")

        # Save the admin profile in Firestore.
        profile_ref = (
            db.collection("admin_profiles")
            .document(user.uid)
        )

        profile = {
            "uid": user.uid,
            "email": email,
            "name": admin["name"],
            "role": "admin",
            "active": True,
            "updated_at": firestore.SERVER_TIMESTAMP,
        }

        # Preserve the original creation timestamp.
        if not profile_ref.get().exists:
            profile["created_at"] = firestore.SERVER_TIMESTAMP

        profile_ref.set(profile, merge=True)

        print(f"Admin profile saved: {email}")

        return True

    except Exception as error:

        print(f"FAILED: {email}: {error}")

        return False


# ========================================
# MAIN ADMIN SETUP
# ========================================

def create_admins():

    validate_admins()

    print("\nKISAN ADMIN ACCOUNT SETUP")
    print("=" * 45)

    successful = 0
    failed = []

    for admin in ADMINS:

        print(f"\nProcessing: {admin['email']}")

        if create_admin(admin):
            successful += 1
        else:
            failed.append(admin["email"])

    print("\n" + "=" * 45)
    print("ADMIN SETUP SUMMARY")
    print("=" * 45)

    print(f"Successful: {successful}/4")
    print(f"Failed: {len(failed)}/4")

    if failed:

        print("\nAccounts requiring attention:")

        for email in failed:
            print(f"- {email}")

        print("\nAdmin setup was not fully successful.")
        sys.exit(1)

    print("\nAll four administrator accounts are configured.")
    print("Check Firebase Authentication and Firestore.")


# ========================================
# EXECUTION
# ========================================

if __name__ == "__main__":
    create_admins()
