# KISAN Admin Panel

A Flask-based administration portal for the **KISAN** agricultural platform. It provides secure administrator authentication via Firebase Authentication, user directory management backed by Cloud Firestore, and KYC document verification with authenticated Cloudinary storage.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Local Setup](#local-setup)
  - [1. Clone the Repository](#1-clone-the-repository)
  - [2. Create and Activate a Virtual Environment](#2-create-and-activate-a-virtual-environment)
  - [3. Install Dependencies](#3-install-dependencies)
  - [4. Add the Firebase Service Account Key](#4-add-the-firebase-service-account-key)
  - [5. Configure Environment Variables](#5-configure-environment-variables)
  - [6. Set Up Administrator Accounts (First Time Only)](#6-set-up-administrator-accounts-first-time-only)
  - [7. Run the Application](#7-run-the-application)
- [Routes & API Endpoints](#routes--api-endpoints)
- [Running in Production](#running-in-production)
- [Security Notes](#security-notes)
- [Troubleshooting](#troubleshooting)

---

## Features

- **Administrator Authentication:** Email/password sign-in verified through Firebase Authentication REST API, ID token revocation checks (`check_revoked=True`), allow-listed admin emails, and `admin: true` custom claims.
- **Session Security:** HTTP-only, `SameSite=Lax` sessions with a 30-minute expiration and `Cache-Control: no-store` headers on responses.
- **Admin Dashboard:** Overview portal protected behind the `@login_required` decorator.
- **Registered Users Directory:** Lists users stored in Firestore (`users` collection) with role, account status, KYC status, profile details, and registration date.
- **KYC Verification & Document API:**
  - Role-specific document checklists (`farmer`, `buyer`, `wholesaler`, `vet`, `logisticProvider`).
  - Admin review workflow to inspect and approve/reject KYC submissions atomically in Firestore.
  - Short-lived signed Cloudinary preview URLs for authenticated KYC documents.
  - Bearer-token-authenticated endpoints for Flutter client uploads (`upload-signature` and `submit`).

---

## Tech Stack

- **Backend:** Python, Flask, Gunicorn
- **Authentication & Database:** Firebase Admin SDK, Firebase Auth REST API, Cloud Firestore
- **Media Storage:** Cloudinary (`cloudinary==1.49.0`)
- **Frontend:** Jinja2 HTML templates, CSS, vanilla JavaScript
- **Configuration:** `python-dotenv`, `requests`

---

## Project Structure

```text
Kissan_Admin/
├── app.py                        # Flask app entry point & blueprint registration
├── config.py                     # Environment variable loading & validation
├── firebase.py                   # Firebase Admin SDK & Firestore initialization
├── create_admin.py               # One-time script to configure the 4 admin accounts
├── requirements.txt              # Python dependencies
├── routes/
│   ├── __init__.py
│   ├── accounts.py               # Placeholder for future account routes
│   ├── auth.py                   # Login, logout, and @login_required decorator
│   ├── dashboard.py              # Admin dashboard route
│   ├── kyc.py                    # KYC admin page, review API & Flutter upload API
│   └── users.py                  # Registered users management route
├── services/
│   ├── __init__.py
│   ├── cloudinary_service.py     # Signed uploads, asset verification & preview URLs
│   └── firebase_auth_service.py  # @firebase_user_required Bearer token decorator
├── static/
│   ├── css/                      # dashboard.css, kyc.css, login.css, users.css
│   └── js/                       # auth.js, dashboard.js, kyc.js, users.js
└── templates/
    ├── base.html
    ├── dashboard.html
    ├── kyc.html
    ├── login.html
    ├── users.html
    └── partials/
        ├── sidebar.html
        └── topbar.html
```

---

## Prerequisites

Before you start, make sure you have:

- **Python 3.10+** and `pip`
- **Git**
- Access to the project's **Firebase** project (`Firebase Console` credentials + service account JSON)
- Access to the project's **Cloudinary** account (`cloud_name`, `api_key`, `api_secret`)
- The **four authorized admin email addresses** (the app validates that exactly four unique admin emails are configured)

---

## Local Setup

### 1. Clone the Repository

```bash
git clone https://github.com/Bhupendra-tec/Kissan_Admin.git
cd Kissan_Admin
```

### 2. Create and Activate a Virtual Environment

**macOS / Linux:**

```bash
python3 -m venv .venv
source .venv/bin/activate
```

**Windows (PowerShell):**

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Add the Firebase Service Account Key

Obtain the Firebase Admin service account JSON file from the project owner (or generate one in **Firebase Console → Project Settings → Service accounts**).

Place it at:

```text
secrets/firebase-service-account.json
```

> **Important:** Never commit this file or share it in public channels.

### 5. Configure Environment Variables

Create a `.env` file in the project root directory with the following variables (ask the project owner for the actual values):

```env
# Flask
SECRET_KEY=replace-with-a-long-random-secret-key

# Firebase
FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_WEB_API_KEY=your-firebase-web-api-key
GOOGLE_APPLICATION_CREDENTIALS=secrets/firebase-service-account.json

# Authorized Administrator Emails (must be exactly 4 unique valid emails)
ADMIN_1_EMAIL=admin1@example.com
ADMIN_2_EMAIL=admin2@example.com
ADMIN_3_EMAIL=admin3@example.com
ADMIN_4_EMAIL=admin4@example.com

# Administrator Passwords (only used by create_admin.py; min 12 characters each)
ADMIN_1_PASSWORD=change-this-strong-password-1
ADMIN_2_PASSWORD=change-this-strong-password-2
ADMIN_3_PASSWORD=change-this-strong-password-3
ADMIN_4_PASSWORD=change-this-strong-password-4

# Cloudinary
CLOUDINARY_CLOUD_NAME=your-cloudinary-cloud-name
CLOUDINARY_API_KEY=your-cloudinary-api-key
CLOUDINARY_API_SECRET=your-cloudinary-api-secret
```

### 6. Set Up Administrator Accounts (First Time Only)

If the admin accounts are not yet configured in Firebase Authentication and Firestore, run:

```bash
python3 create_admin.py
```

What this script does:
- Validates all four unique admin emails and ensures each password is at least 12 characters.
- Creates a Firebase Auth account **only if the email does not already exist**.
  - Existing accounts keep their current Firebase password unchanged.
- Assigns the custom claim `{"admin": True}` to each account.
- Creates/updates each profile in Firestore under `admin_profiles/{uid}`.

### 7. Run the Application

```bash
python3 app.py
```

The server starts on port **5001**:

- Open **http://127.0.0.1:5001** in your browser.
- You will be redirected to `/login`.

---

## Routes & API Endpoints

### Admin Web Pages

| Route | Method | Auth | Description |
| --- | --- | --- | --- |
| `/` | `GET` | Public | Redirects to `/login` |
| `/login` | `GET`, `POST` | Public | Admin sign-in page |
| `/logout` | `POST` | Session | Clears the admin session and redirects to `/login` |
| `/dashboard` | `GET` | Admin Session | Admin dashboard overview |
| `/users` | `GET` | Admin Session | Registered users directory from Firestore |
| `/kyc` | `GET` | Admin Session | KYC verification dashboard |

### Admin KYC API

| Route | Method | Auth | Description |
| --- | --- | --- | --- |
| `/api/admin/kyc` | `GET` | Admin Session | Fetch KYC applications |
| `/api/admin/kyc/<uid>/review` | `POST` | Admin Session | Approve or reject a user's KYC application |
| `/api/admin/kyc/<uid>/documents/<document_key>/preview` | `GET` | Admin Session | Generate a short-lived signed Cloudinary preview URL |

### Client (Flutter) KYC API

| Route | Method | Auth | Description |
| --- | --- | --- | --- |
| `/api/kyc/upload-signature` | `POST` | Firebase Bearer Token | Return a signed payload for direct authenticated upload to Cloudinary |
| `/api/kyc/submit` | `POST` | Firebase Bearer Token | Verify uploaded assets against Cloudinary and submit KYC details |

---

## Running in Production

Do not run Flask's built-in development server (`debug=True`) in production. Use Gunicorn instead:

```bash
gunicorn -w 4 -b 0.0.0.0:5001 app:app
```

Before deploying:
1. Serve the app over **HTTPS**.
2. Update `SESSION_COOKIE_SECURE=True` in `app.py`.
3. Provide all required environment variables through your hosting platform's secret manager rather than committing `.env`.

---

## Security Notes

- **Never commit secrets:** Keep `.env`, `secrets/`, and `*.pyc` / `__pycache__/` out of Git.
- **Create a local `.gitignore`** if your clone doesn't have one yet:
  ```gitignore
  .env
  secrets/
  __pycache__/
  *.pyc
  .venv/
  venv/
  .DS_Store
  *.log
  *.backup
  *.before_*
  ```
- **Admin access requires all three checks:** email in `ADMIN_EMAILS`, account not disabled in Firebase Auth, and `admin: true` custom claim on the user/token.
- **Keep `SECRET_KEY` private:** Generate a strong random value (e.g., `python3 -c "import secrets; print(secrets.token_hex(32))"`).

---

## Troubleshooting

- **`ModuleNotFoundError: No module named 'firebase_admin'` (or another package)**
  Make sure your virtual environment (or the same Python interpreter where you installed `requirements.txt`) is active. Verify with `which python3` (macOS/Linux) or `where python` (Windows), then run `pip install -r requirements.txt`.

- **`ValueError: Missing required environment variable: ...`**
  Check that `.env` exists in the project root directory and defines every variable listed in [Configure Environment Variables](#5-configure-environment-variables).

- **`FileNotFoundError: Firebase service account file not found`**
  Ensure `secrets/firebase-service-account.json` exists and matches the path set in `GOOGLE_APPLICATION_CREDENTIALS`.

- **`ValueError: Exactly four unique admin emails must be configured.`**
  All four variables `ADMIN_1_EMAIL` through `ADMIN_4_EMAIL` must be set to unique, valid email addresses containing `@`.

- **`Invalid email or password.` even with `.env` passwords**
  If an admin email already existed in Firebase Authentication (for example, created via the main KISAN app), `create_admin.py` preserves the existing Firebase password and does not overwrite it with `.env`. Sign in using that account's existing Firebase password (or reset it intentionally in Firebase Console).

- **Port `5001` already in use**
  Stop the process currently using port `5001`, or change `port=5001` in `app.py` to another free port.
