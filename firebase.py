
import os

import firebase_admin
from firebase_admin import credentials, firestore

from config import FIREBASE_PROJECT_ID


# ========================================
# FIREBASE INITIALIZATION
# ========================================

SERVICE_ACCOUNT_PATH = os.getenv("GOOGLE_APPLICATION_CREDENTIALS")

if not SERVICE_ACCOUNT_PATH:
    raise ValueError(
        "GOOGLE_APPLICATION_CREDENTIALS is missing from .env"
    )

if not os.path.isfile(SERVICE_ACCOUNT_PATH):
    raise FileNotFoundError(
        f"Firebase service account file not found: {SERVICE_ACCOUNT_PATH}"
    )


# Initialize Firebase only once
if not firebase_admin._apps:

    service_account = credentials.Certificate(
        SERVICE_ACCOUNT_PATH
    )

    firebase_admin.initialize_app(
        service_account,
        {
            "projectId": FIREBASE_PROJECT_ID
        }
    )


# ========================================
# FIRESTORE DATABASE
# ========================================

db = firestore.client()
