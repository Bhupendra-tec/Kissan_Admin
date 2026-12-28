
import requests

from functools import wraps

from flask import (
    Blueprint,
    render_template,
    request,
    redirect,
    url_for,
    session,
    flash,
)

from firebase_admin import auth
from config import FIREBASE_WEB_API_KEY, ADMIN_EMAILS


# ========================================
# AUTHENTICATION BLUEPRINT
# ========================================

auth_bp = Blueprint("auth", __name__)


# ========================================
# ADMIN LOGIN REQUIRED DECORATOR
# ========================================

def login_required(function):

    @wraps(function)
    def wrapper(*args, **kwargs):

        uid = session.get("admin_uid")

        if not uid:
            return redirect(url_for("auth.login"))

        try:
            user = auth.get_user(uid)

            email = (user.email or "").lower()
            claims = user.custom_claims or {}

            if (
                email not in ADMIN_EMAILS
                or user.disabled
                or claims.get("admin") is not True
            ):
                session.clear()
                flash("Your administrator access is unavailable.", "error")
                return redirect(url_for("auth.login"))

        except Exception:
            session.clear()
            flash("Please log in again.", "error")
            return redirect(url_for("auth.login"))

        return function(*args, **kwargs)

    return wrapper


# ========================================
# HOME ROUTE
# ========================================

@auth_bp.route("/", methods=["GET"])
def home():

    return redirect(url_for("auth.login"))


# ========================================
# ADMIN LOGIN
# ========================================

@auth_bp.route("/login", methods=["GET", "POST"])
def login():

    if session.get("admin_uid"):
        return redirect(url_for("dashboard.index"))

    if request.method == "POST":

        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")

        # Check authorized email
        if email not in ADMIN_EMAILS:

            flash(
                "This account is not authorized.",
                "error"
            )

            return render_template("login.html")

        if not password:

            flash(
                "Please enter your password.",
                "error"
            )

            return render_template("login.html")

        try:

            # Authenticate using Firebase Authentication REST API
            response = requests.post(
                "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword",
                params={"key": FIREBASE_WEB_API_KEY},
                json={
                    "email": email,
                    "password": password,
                    "returnSecureToken": True,
                },
                timeout=15,
            )

            if not response.ok:

                flash(
                    "Invalid email or password.",
                    "error"
                )

                return render_template("login.html")

            data = response.json()

            # Verify Firebase ID token
            decoded = auth.verify_id_token(
                data["idToken"],
                check_revoked=True,
            )

            uid = decoded["uid"]

            # Get Firebase user details
            user = auth.get_user(uid)

            user_email = (user.email or "").lower()

            # Verify admin permissions
            if (
                user_email not in ADMIN_EMAILS
                or user.disabled
                or decoded.get("admin") is not True
            ):

                flash(
                    "You do not have administrator permission.",
                    "error"
                )

                return render_template("login.html")

            # Create secure session
            session.clear()
            session.permanent = True

            session["admin_uid"] = user.uid
            session["admin_email"] = user.email

            return redirect(url_for("dashboard.index"))

        except requests.Timeout:

            flash(
                "Authentication timed out. Please try again.",
                "error"
            )

        except requests.RequestException:

            flash(
                "Authentication service is unavailable.",
                "error"
            )

        except Exception:

            flash(
                "Login verification failed. Please try again.",
                "error"
            )

    return render_template("login.html")


# ========================================
# ADMIN LOGOUT
# ========================================

@auth_bp.route("/logout", methods=["POST"])
def logout():

    session.clear()

    flash(
        "You have successfully logged out.",
        "success"
    )

    return redirect(url_for("auth.login"))
