import time
import uuid

import cloudinary
import cloudinary.api
import cloudinary.utils

from config import (
    CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET,
)


cloudinary.config(
    cloud_name=CLOUDINARY_CLOUD_NAME,
    api_key=CLOUDINARY_API_KEY,
    api_secret=CLOUDINARY_API_SECRET,
    secure=True,
)


def test_cloudinary_connection():
    return cloudinary.api.ping()


def generate_kyc_upload_signature(
    user_id: str,
    role: str,
    document_key: str,
    resource_type: str,
    allowed_formats: str,
):
    timestamp = int(time.time())

    folder = f"kissan/kyc/{role}/{user_id}"
    public_id = f"{document_key}_{uuid.uuid4().hex}"

    params_to_sign = {
        "timestamp": timestamp,
        "folder": folder,
        "public_id": public_id,
        "type": "authenticated",
        "overwrite": "false",
        "allowed_formats": allowed_formats,
    }

    signature = cloudinary.utils.api_sign_request(
        params_to_sign,
        CLOUDINARY_API_SECRET,
    )

    return {
        "signature": signature,
        "apiKey": CLOUDINARY_API_KEY,
        "cloudName": CLOUDINARY_CLOUD_NAME,
        "timestamp": timestamp,
        "folder": folder,
        "publicId": public_id,
        "assetType": "authenticated",
        "resourceType": resource_type,
        "allowedFormats": allowed_formats,
        "overwrite": False,
    }


def verify_kyc_asset(
    public_id: str,
    asset_id: str,
    resource_type: str,
    asset_type: str,
    expected_format: str,
    expected_size: int,
    expected_folder: str,
):
    """
    Verify a KYC asset directly against Cloudinary's Admin API.
    Client-supplied metadata is never treated as proof of upload.
    """

    result = cloudinary.api.resource(
        public_id,
        resource_type=resource_type,
        type=asset_type,
    )

    actual_public_id = result.get("public_id")
    actual_asset_id = result.get("asset_id")
    actual_resource_type = result.get("resource_type")
    actual_asset_type = result.get("type")
    actual_format = str(result.get("format", "")).lower()
    actual_size = result.get("bytes")

    if actual_public_id != public_id:
        raise ValueError("Cloudinary public ID mismatch.")

    if actual_asset_id != asset_id:
        raise ValueError("Cloudinary asset ID mismatch.")

    if actual_resource_type != resource_type:
        raise ValueError("Cloudinary resource type mismatch.")

    if actual_asset_type != asset_type:
        raise ValueError("Cloudinary asset type mismatch.")

    if actual_format != expected_format:
        raise ValueError("Cloudinary format mismatch.")

    if not isinstance(actual_size, int):
        raise ValueError("Invalid Cloudinary file size.")

    if actual_size <= 0 or actual_size > 5 * 1024 * 1024:
        raise ValueError("Cloudinary file exceeds the size limit.")

    if actual_size != expected_size:
        raise ValueError("Cloudinary file size mismatch.")

    # Verify the public ID belongs to this user's KYC path.
    if not public_id.startswith(expected_folder + "/"):
        raise ValueError("Cloudinary public ID folder mismatch.")

    # Also verify the asset's actual Media Library folder.
    # Dynamic folder mode returns asset_folder; fixed folder mode returns folder.
    actual_folder = result.get("asset_folder") or result.get("folder")

    if not isinstance(actual_folder, str):
        raise ValueError("Cloudinary asset folder metadata is missing.")

    if actual_folder.strip("/").casefold() != expected_folder.strip("/").casefold():
        raise ValueError("Cloudinary asset folder mismatch.")

    return {
        "publicId": actual_public_id,
        "assetId": actual_asset_id,
        "resourceType": actual_resource_type,
        "assetType": actual_asset_type,
        "format": actual_format,
        "fileSize": actual_size,
    }



def generate_kyc_preview_url(
    public_id: str,
    file_format: str,
    resource_type: str,
    expires_in: int = 300,
):
    """Generate a short-lived signed URL for an authenticated KYC asset."""
    expires_at = int(time.time()) + expires_in

    preview_url = cloudinary.utils.private_download_url(
        public_id,
        file_format,
        resource_type=resource_type,
        type="authenticated",
        expires_at=expires_at,
    )

    return {
        "url": preview_url,
        "expiresAt": expires_at,
    }
