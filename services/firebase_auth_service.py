from functools import wraps

from flask import request, jsonify, g
from firebase_admin import auth


def firebase_user_required(function):
    """
    Authenticate Flutter requests using Firebase ID tokens.
    """

    @wraps(function)
    def wrapper(*args, **kwargs):

        authorization = request.headers.get("Authorization", "")

        if not authorization.startswith("Bearer "):
            return jsonify({
                "success": False,
                "message": "Missing Firebase authentication token."
            }), 401

        id_token = authorization.split(" ", 1)[1].strip()

        if not id_token:
            return jsonify({
                "success": False,
                "message": "Invalid authentication token."
            }), 401

        try:
            decoded_token = auth.verify_id_token(
                id_token,
                check_revoked=True
            )

            g.firebase_user = decoded_token

        except Exception:
            return jsonify({
                "success": False,
                "message": "Authentication failed. Please log in again."
            }), 401

        return function(*args, **kwargs)

    return wrapper
