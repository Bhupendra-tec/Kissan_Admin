
import firebase  # Initialize Firebase before loading routes

from datetime import timedelta
from flask import Flask
from config import SECRET_KEY

from routes.auth import auth_bp
from routes.dashboard import dashboard_bp
from routes.kyc import kyc_bp
from routes.users import users_bp



# ========================================
# CREATE FLASK APPLICATION
# ========================================

app = Flask(__name__)

app.config.update(
    SECRET_KEY=SECRET_KEY,

    # Session security
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=False,  # Change to True when deployed with HTTPS

    # Session expires after 30 minutes
    PERMANENT_SESSION_LIFETIME=timedelta(minutes=30),
)


# ========================================
# REGISTER BLUEPRINTS
# ========================================

app.register_blueprint(auth_bp)
app.register_blueprint(dashboard_bp)
app.register_blueprint(kyc_bp)
app.register_blueprint(users_bp)


# ========================================
# PREVENT PRIVATE PAGE CACHING
# ========================================

@app.after_request
def prevent_private_page_caching(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    return response


# ========================================
# RUN APPLICATION
# ========================================

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=5001,
        debug=True,
    )