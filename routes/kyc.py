import logging
import os
from datetime import datetime, timezone

from flask import Blueprint, render_template, session, request, jsonify, g
from firebase_admin import firestore as admin_firestore

from routes.auth import login_required
from services.firebase_auth_service import firebase_user_required
from services.cloudinary_service import (
    generate_kyc_upload_signature,
    verify_kyc_asset,
    generate_kyc_preview_url,
)
from firebase import db


kyc_bp = Blueprint("kyc", __name__)

MAX_FILE_SIZE = 5 * 1024 * 1024

ROLE_DOCUMENTS = {
    "farmer": [
        "citizenship_front",
        "citizenship_back",
        "farm_registration",
    ],
    "buyer": [
        "citizenship_front",
        "business_registration",
    ],
    "wholesaler": [
        "owner_identity",
        "business_registration",
        "tax_certificate",
    ],
    "vet": [
        "citizenship_front",
        "academic_certificate",
        "professional_license",
    ],
    "logisticProvider": [
        "citizenship_front",
        "driving_license",
        "vehicle_registration",
        "vehicle_insurance",
    ],
}

REQUIRED_ROLE_DOCUMENTS = {
    "farmer": [
        "citizenship_front",
        "citizenship_back",
    ],
    "buyer": [
        "citizenship_front",
    ],
    "wholesaler": [
        "owner_identity",
        "business_registration",
        "tax_certificate",
    ],
    "vet": [
        "citizenship_front",
        "academic_certificate",
        "professional_license",
    ],
    "logisticProvider": [
        "citizenship_front",
        "driving_license",
        "vehicle_registration",
    ],
}

ALLOWED_FORMATS = {
    "jpg": ("image", "image/jpeg"),
    "jpeg": ("image", "image/jpeg"),
    "png": ("image", "image/png"),
    "pdf": ("raw", "application/pdf"),
}


def get_firestore_user(uid):
    snapshot = db.collection("users").document(uid).get()

    if not snapshot.exists:
        return None

    return snapshot.to_dict() or {}


# ========================================
# EXISTING ADMIN KYC PAGE
# ========================================

@kyc_bp.route("/kyc")
@login_required
def index():
    return render_template(
        "kyc.html",
        admin_email=session.get("admin_email")
    )


# ========================================
# ADMIN KYC APPLICATIONS API
# ========================================

def _serialize_kyc_timestamp(value):
    """Convert Firestore timestamps into JSON-safe ISO strings."""
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return None


def _display_kyc_role(role):
    role_labels = {
        "farmer": "Farmer",
        "buyer": "Buyer",
        "wholesaler": "Wholesaler",
        "vet": "Vet / Expert",
        "logisticProvider": "Logistics",
    }
    return role_labels.get(role, str(role or "Unknown"))


@kyc_bp.route("/api/admin/kyc", methods=["GET"])
@login_required
def admin_kyc_applications():
    """Return real KYC submissions for authenticated administrators."""
    try:
        applications = []

        for snapshot in db.collection("kyc_submissions").stream():
            submission = snapshot.to_dict() or {}
            uid = submission.get("userId") or snapshot.id

            if not isinstance(uid, str) or not uid.strip():
                continue

            user_data = get_firestore_user(uid) or {}

            role = (
                submission.get("actorRole")
                or submission.get("role")
                or user_data.get("role")
            )

            raw_status = (
                submission.get("kycStatus")
                or submission.get("submissionStatus")
                or submission.get("status")
                or "pending"
            )

            status = str(raw_status).strip().lower()

            if status in {"verified", "accepted"}:
                status = "approved"
            elif status not in {"pending", "approved", "rejected"}:
                status = "pending"

            documents = []

            raw_documents = submission.get("documents") or []

            if isinstance(raw_documents, list):
                for document in raw_documents:
                    if not isinstance(document, dict):
                        continue

                    document_key = document.get("documentKey")

                    if not isinstance(document_key, str) or not document_key:
                        continue

                    readable_name = " ".join(
                        part.capitalize()
                        for part in document_key.replace("_", " ").split()
                    )

                    documents.append({
                        "documentKey": document_key,
                        "name": readable_name,
                        "fileName": document.get("fileName") or readable_name,
                        "format": document.get("format"),
                        "fileSize": document.get("fileSize"),
                        "mimeType": document.get("mimeType"),
                        "resourceType": document.get("resourceType"),
                        "assetType": document.get("assetType"),
                    })

            submitted_at = (
                submission.get("submittedAt")
                or submission.get("createdAt")
                or submission.get("updatedAt")
            )

            applications.append({
                "id": f"KYC-{uid}",
                "uid": uid,
                "name": (
                    submission.get("fullName")
                    or user_data.get("fullName")
                    or "Unknown User"
                ),
                "email": (
                    submission.get("email")
                    or user_data.get("email")
                    or ""
                ),
                "role": _display_kyc_role(role),
                "status": status.capitalize(),
                "phone": (
                    user_data.get("phoneNumber")
                    or user_data.get("phone")
                    or ""
                ),
                "address": user_data.get("address") or "",
                "submitted": _serialize_kyc_timestamp(submitted_at) or "",
                "documents": documents,
                "rejectionReason": submission.get("rejectionReason") or "",
                "personalDetails": submission.get("personalDetails") or {},
            })

        applications.sort(
            key=lambda item: item.get("submitted") or "",
            reverse=True,
        )

        return jsonify({
            "success": True,
            "count": len(applications),
            "applications": applications,
        }), 200

    except Exception:
        logging.exception("Admin KYC applications could not be loaded.")

        return jsonify({
            "success": False,
            "message": "Could not load KYC applications. Please try again.",
        }), 500



# ========================================
# ADMIN KYC APPROVE / REJECT
# ========================================

@kyc_bp.route(
    "/api/admin/kyc/<uid>/review",
    methods=["POST"],
)
@login_required
def admin_review_kyc(uid):
    """Save an administrator's KYC decision atomically in Firestore."""

    if not uid or len(uid) > 128 or "/" in uid:
        return jsonify({
            "success": False,
            "message": "Invalid applicant ID.",
        }), 400

    data = request.get_json(silent=True) or {}

    decision = str(data.get("status", "")).strip().lower()
    rejection_reason = str(
        data.get("rejectionReason", "")
    ).strip()

    if decision not in ("approved", "rejected"):
        return jsonify({
            "success": False,
            "message": "Choose either approve or reject.",
        }), 400

    if decision == "rejected":
        if not rejection_reason:
            return jsonify({
                "success": False,
                "message": "A rejection reason is required.",
            }), 400

        if len(rejection_reason) > 1000:
            return jsonify({
                "success": False,
                "message": "Rejection reason must be 1000 characters or fewer.",
            }), 400
    else:
        rejection_reason = None

    admin_uid = session.get("admin_uid")
    admin_email = session.get("admin_email")

    if not admin_uid or not admin_email:
        return jsonify({
            "success": False,
            "message": "Administrator session is invalid. Please log in again.",
        }), 401

    submission_ref = (
        db.collection("kyc_submissions").document(uid)
    )
    user_ref = db.collection("users").document(uid)

    try:
        transaction = db.transaction()

        @admin_firestore.transactional
        def apply_review(transaction):
            submission_snapshot = submission_ref.get(
                transaction=transaction
            )

            if not submission_snapshot.exists:
                return {
                    "success": False,
                    "statusCode": 404,
                    "message": "KYC application not found.",
                }

            user_snapshot = user_ref.get(
                transaction=transaction
            )

            if not user_snapshot.exists:
                return {
                    "success": False,
                    "statusCode": 404,
                    "message": "Applicant user profile not found.",
                }

            submission = submission_snapshot.to_dict() or {}

            if submission.get("userId", submission_snapshot.id) != uid:
                return {
                    "success": False,
                    "statusCode": 403,
                    "message": "Application identity mismatch.",
                }

            existing_statuses = [
                str(submission.get(field)).strip().lower()
                for field in ("status", "submissionStatus", "kycStatus")
                if submission.get(field) is not None
            ]

            if (
                not existing_statuses
                or any(status != "pending" for status in existing_statuses)
            ):
                return {
                    "success": False,
                    "statusCode": 409,
                    "message": "This application has already been reviewed or is not pending.",
                }

            review_data = {
                "status": decision,
                "submissionStatus": decision,
                "kycStatus": decision,
                "reviewedAt": admin_firestore.SERVER_TIMESTAMP,
                "reviewedBy": admin_email,
                "reviewedByUid": admin_uid,
                "rejectionReason": rejection_reason,
                "updatedAt": admin_firestore.SERVER_TIMESTAMP,
            }

            transaction.update(submission_ref, review_data)

            transaction.update(user_ref, {
                "kycStatus": decision,
                "kycUpdatedAt": admin_firestore.SERVER_TIMESTAMP,
            })

            return {
                "success": True,
                "message": (
                    "KYC application approved successfully."
                    if decision == "approved"
                    else "KYC application rejected successfully."
                ),
                "status": decision,
                "reviewedBy": admin_email,
            }

        result = apply_review(transaction)

        if not result["success"]:
            return jsonify(result), result["statusCode"]

        return jsonify(result), 200

    except Exception:
        logging.exception(
            "KYC review failed for applicant %s.",
            uid,
        )

        return jsonify({
            "success": False,
            "message": "Could not save the review decision. Please try again.",
        }), 500


# ========================================
# SECURE ADMIN KYC DOCUMENT PREVIEW
# ========================================

@kyc_bp.route(
    "/api/admin/kyc/<uid>/documents/<document_key>/preview",
    methods=["GET"],
)
@login_required
def admin_kyc_document_preview(uid, document_key):
    """Authorize an admin and generate a short-lived private preview URL."""

    if not isinstance(uid, str) or not uid.strip():
        return jsonify({
            "success": False,
            "message": "Invalid applicant."
        }), 400

    try:
        snapshot = db.collection("kyc_submissions").document(uid).get()

        if not snapshot.exists:
            return jsonify({
                "success": False,
                "message": "KYC application not found."
            }), 404

        submission = snapshot.to_dict() or {}

        if submission.get("userId", snapshot.id) != uid:
            return jsonify({
                "success": False,
                "message": "Application identity mismatch."
            }), 403

        role = submission.get("actorRole") or submission.get("role")

        if role not in ROLE_DOCUMENTS:
            return jsonify({
                "success": False,
                "message": "Invalid applicant role."
            }), 400

        if document_key not in ROLE_DOCUMENTS[role]:
            return jsonify({
                "success": False,
                "message": "Document is not permitted for this role."
            }), 403

        documents = submission.get("documents") or []

        matches = [
            item for item in documents
            if isinstance(item, dict)
            and item.get("documentKey") == document_key
        ]

        if len(matches) != 1:
            return jsonify({
                "success": False,
                "message": "Document not found or ambiguous."
            }), 404

        document = matches[0]

        public_id = document.get("publicId")
        asset_id = document.get("assetId")
        resource_type = document.get("resourceType")
        asset_type = document.get("assetType")
        file_format = str(document.get("format") or "").lower()
        file_size = document.get("fileSize")

        if file_format not in ALLOWED_FORMATS:
            return jsonify({
                "success": False,
                "message": "Unsupported stored document format."
            }), 400

        expected_resource, _ = ALLOWED_FORMATS[file_format]

        if (
            not isinstance(public_id, str)
            or not isinstance(asset_id, str)
            or resource_type != expected_resource
            or asset_type != "authenticated"
            or not isinstance(file_size, int)
            or isinstance(file_size, bool)
        ):
            return jsonify({
                "success": False,
                "message": "Stored document metadata is invalid."
            }), 400

        expected_folder = f"kissan/kyc/{role}/{uid}"

        # Verify the asset against Cloudinary before issuing a preview URL.
        verified = verify_kyc_asset(
            public_id=public_id,
            asset_id=asset_id,
            resource_type=resource_type,
            asset_type=asset_type,
            expected_format=file_format,
            expected_size=file_size,
            expected_folder=expected_folder,
        )

        preview = generate_kyc_preview_url(
            public_id=verified["publicId"],
            file_format=verified["format"],
            resource_type=verified["resourceType"],
            expires_in=300,
        )

        return jsonify({
            "success": True,
            "previewUrl": preview["url"],
            "expiresAt": preview["expiresAt"],
            "fileName": document.get("fileName") or document_key,
            "mimeType": document.get("mimeType") or "",
        }), 200

    except Exception:
        logging.exception(
            "Secure KYC preview generation failed for applicant %s.",
            uid,
        )

        return jsonify({
            "success": False,
            "message": "Could not securely open this document."
        }), 500


# ========================================
# FLUTTER KYC UPLOAD AUTHORIZATION
# ========================================

@kyc_bp.route("/api/kyc/upload-signature", methods=["POST"])
@firebase_user_required
def create_upload_signature():

    uid = g.firebase_user["uid"]
    data = request.get_json(silent=True) or {}

    document_key = data.get("documentKey")
    file_format = str(data.get("format", "")).lower()
    file_size = data.get("fileSize")

    if not isinstance(document_key, str):
        return jsonify({
            "success": False,
            "message": "Invalid document type."
        }), 400

    if file_format not in ALLOWED_FORMATS:
        return jsonify({
            "success": False,
            "message": "Unsupported file format."
        }), 400

    if (
        not isinstance(file_size, int)
        or isinstance(file_size, bool)
        or file_size <= 0
        or file_size > MAX_FILE_SIZE
    ):
        return jsonify({
            "success": False,
            "message": "File must be between 1 byte and 5 MB."
        }), 400

    user_data = get_firestore_user(uid)

    if user_data is None:
        return jsonify({
            "success": False,
            "message": "User profile not found."
        }), 404

    role = user_data.get("role")

    if role not in ROLE_DOCUMENTS:
        return jsonify({
            "success": False,
            "message": "Invalid or unsupported user role."
        }), 403

    if document_key not in ROLE_DOCUMENTS[role]:
        return jsonify({
            "success": False,
            "message": "This document is not allowed for your role."
        }), 403

    resource_type, _ = ALLOWED_FORMATS[file_format]

    allowed_formats = (
        "pdf" if file_format == "pdf"
        else "jpg,jpeg,png"
    )

    try:
        upload_data = generate_kyc_upload_signature(
            user_id=uid,
            role=role,
            document_key=document_key,
            resource_type=resource_type,
            allowed_formats=allowed_formats,
        )

        return jsonify({
            "success": True,
            "upload": upload_data,
        }), 200

    except Exception:
        logging.exception("KYC upload signature generation failed.")

        return jsonify({
            "success": False,
            "message": "Could not authorize document upload."
        }), 500


# ========================================
# FLUTTER KYC SUBMISSION
# ========================================

@kyc_bp.route("/api/kyc/submit", methods=["POST"])
@firebase_user_required
def submit_kyc():

    uid = g.firebase_user["uid"]
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "Invalid submission data."
        }), 400

    user_data = get_firestore_user(uid)

    if user_data is None:
        return jsonify({
            "success": False,
            "message": "User profile not found."
        }), 404

    role = user_data.get("role")

    if role not in ROLE_DOCUMENTS:
        return jsonify({
            "success": False,
            "message": "Invalid or unsupported user role."
        }), 403

    current_status = str(user_data.get("kycStatus", "")).lower()

    if current_status in ["approved", "verified"]:
        return jsonify({
            "success": False,
            "message": "Your KYC has already been approved."
        }), 409

    documents = data.get("documents")
    personal_details = data.get("personalDetails", {})

    if not isinstance(documents, list) or not documents:
        return jsonify({
            "success": False,
            "message": "Please upload your required documents."
        }), 400

    if len(documents) > len(ROLE_DOCUMENTS[role]):
        return jsonify({
            "success": False,
            "message": "Too many documents submitted."
        }), 400

    if not isinstance(personal_details, dict):
        return jsonify({
            "success": False,
            "message": "Invalid personal details."
        }), 400

    verified_documents = []
    submitted_keys = set()

    expected_folder = f"kissan/kyc/{role}/{uid}"

    for document in documents:

        if not isinstance(document, dict):
            return jsonify({
                "success": False,
                "message": "Invalid document information."
            }), 400

        document_key = document.get("documentKey")
        public_id = document.get("publicId")
        asset_id = document.get("assetId")
        resource_type = document.get("resourceType")
        asset_type = document.get("assetType")
        file_format = str(document.get("format", "")).lower()
        file_size = document.get("fileSize")
        file_name = document.get("fileName")
        mime_type = document.get("mimeType")

        if (
            not isinstance(document_key, str)
            or document_key not in ROLE_DOCUMENTS[role]
        ):
            return jsonify({
                "success": False,
                "message": "Invalid document type for your role."
            }), 403

        if document_key in submitted_keys:
            return jsonify({
                "success": False,
                "message": "Duplicate document submitted."
            }), 400

        submitted_keys.add(document_key)

        if file_format not in ALLOWED_FORMATS:
            return jsonify({
                "success": False,
                "message": "Unsupported document format."
            }), 400

        expected_resource, expected_mime = ALLOWED_FORMATS[file_format]

        if (
            resource_type != expected_resource
            or asset_type != "authenticated"
            or mime_type != expected_mime
        ):
            return jsonify({
                "success": False,
                "message": "Invalid document type or format."
            }), 400

        if (
            not isinstance(public_id, str)
            or not isinstance(asset_id, str)
            or not public_id
            or not asset_id
        ):
            return jsonify({
                "success": False,
                "message": "Missing Cloudinary asset information."
            }), 400

        if (
            not isinstance(file_size, int)
            or isinstance(file_size, bool)
            or file_size <= 0
            or file_size > MAX_FILE_SIZE
        ):
            return jsonify({
                "success": False,
                "message": "Invalid document file size."
            }), 400

        if (
            not isinstance(file_name, str)
            or not file_name.strip()
            or len(file_name) > 255
            or os.path.basename(file_name) != file_name
            or "/" in file_name
            or "\\" in file_name
        ):
            return jsonify({
                "success": False,
                "message": "Invalid document filename."
            }), 400

        try:
            verified = verify_kyc_asset(
                public_id=public_id,
                asset_id=asset_id,
                resource_type=resource_type,
                asset_type=asset_type,
                expected_format=file_format,
                expected_size=file_size,
                expected_folder=expected_folder,
            )

        except Exception:
            logging.exception(
                "Cloudinary KYC verification failed for user %s.",
                uid
            )

            return jsonify({
                "success": False,
                "message": (
                    "One or more documents could not be verified. "
                    "Please upload them again."
                )
            }), 400

        verified_documents.append({
            "documentKey": document_key,
            **verified,
            "fileName": file_name,
            "mimeType": expected_mime,
            "storageProvider": "cloudinary",
            "uploadedAt": datetime.now(timezone.utc).isoformat(),
        })

    missing_documents = [
        key
        for key in REQUIRED_ROLE_DOCUMENTS[role]
        if key not in submitted_keys
    ]

    if missing_documents:
        return jsonify({
            "success": False,
            "message": "Some required documents are missing.",
            "missingDocuments": missing_documents,
        }), 400

    # Identity fields always come from Firestore, not Flutter.
    submission_data = {
        "userId": uid,
        "actorRole": role,
        "role": role,
        "fullName": user_data.get("fullName", ""),
        "email": user_data.get("email", ""),
        "kycStatus": "pending",
        "submissionStatus": "pending",
        "status": "pending",
        "personalDetails": personal_details,
        "documents": verified_documents,
        "documentPaths": [
            document["publicId"]
            for document in verified_documents
        ],
        "storageProvider": "cloudinary",
        "createdAt": admin_firestore.SERVER_TIMESTAMP,
        "submittedAt": admin_firestore.SERVER_TIMESTAMP,
        "updatedAt": admin_firestore.SERVER_TIMESTAMP,
        "reviewedAt": None,
        "reviewedBy": None,
        "rejectionReason": None,
    }

    try:
        batch = db.batch()

        submission_ref = (
            db.collection("kyc_submissions").document(uid)
        )

        user_ref = db.collection("users").document(uid)

        batch.set(
            submission_ref,
            submission_data,
            merge=True
        )

        batch.update(user_ref, {
            "kycStatus": "pending",
            "kycUpdatedAt": admin_firestore.SERVER_TIMESTAMP,
        })

        batch.commit()

        return jsonify({
            "success": True,
            "message": "KYC submitted successfully.",
            "kycStatus": "pending",
        }), 200

    except Exception:
        logging.exception("KYC Firestore submission failed for user %s.", uid)

        return jsonify({
            "success": False,
            "message": "Could not save your KYC submission. Please try again."
        }), 500
