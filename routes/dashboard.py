
from flask import Blueprint, render_template, session

from routes.auth import login_required


# ========================================
# DASHBOARD BLUEPRINT
# ========================================

dashboard_bp = Blueprint("dashboard", __name__)


# ========================================
# ADMIN DASHBOARD
# ========================================

@dashboard_bp.route("/dashboard", methods=["GET"])
@login_required
def index():

    return render_template(
        "dashboard.html",
        admin_email=session.get("admin_email")
    )
