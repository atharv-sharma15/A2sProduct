"""Login: every request carries a Firebase ID token (phone OTP or Google sign-in) that we verify here.

Setup (backend/.env):
  FIREBASE_SERVICE_ACCOUNT=/path/to/service-account.json   # needed for push to the Android app too
  # or, for token checks only:
  FIREBASE_PROJECT_ID=your-project-id

Local testing before Firebase exists: AUTH_DEV_MODE=true accepts "Bearer dev:<any-id>".
Never turn dev mode on for a server other people can reach.
"""

import logging
import json
import os
from dataclasses import dataclass

import firebase_admin
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from google.auth.credentials import AnonymousCredentials
from firebase_admin import auth as fb_auth
from firebase_admin import credentials

from . import db

log = logging.getLogger(__name__)

DEV_MODE = os.getenv("AUTH_DEV_MODE", "false").lower() == "true"
_app: firebase_admin.App | None = None


class _NoCredential(credentials.Base):
    def get_credential(self):
        return AnonymousCredentials()


def firebase_app() -> firebase_admin.App | None:
    """The Firebase Admin app, or None when Firebase isn't configured."""
    global _app
    if _app is None:
        sa = os.getenv("FIREBASE_SERVICE_ACCOUNT")
        project = os.getenv("FIREBASE_PROJECT_ID")
        if sa:
            # A path to the JSON file (local), or the JSON itself (hosts without files, e.g. Render)
            cert = json.loads(sa) if sa.lstrip().startswith("{") else sa
            _app = firebase_admin.initialize_app(credentials.Certificate(cert))
        elif project:
            # Checking ID tokens needs only the project ID and Google's public keys: don't look for
            # Google Cloud credentials on the machine (there are none on a laptop or Render)
            _app = firebase_admin.initialize_app(_NoCredential(), options={"projectId": project})
    return _app


def has_service_account() -> bool:
    return bool(os.getenv("FIREBASE_SERVICE_ACCOUNT")) and firebase_app() is not None


@dataclass
class User:
    uid: str
    phone: str = ""
    email: str = ""


# Reads "Authorization: Bearer <token>". Declared as a security scheme so the /docs page shows an
# "Authorize" button (Swagger UI never sends a plain header parameter named Authorization).
# auto_error=False: we return our own 401 message instead of FastAPI's default 403.
bearer = HTTPBearer(auto_error=False, description="Firebase ID token (or dev:<name> in AUTH_DEV_MODE)")


def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer)) -> User:
    """FastAPI dependency: the logged-in user, or 401."""
    token = creds.credentials if creds else ""
    if not token:
        raise HTTPException(401, "Please log in")

    if DEV_MODE and token.startswith("dev:"):
        user = User(uid="dev-" + token[4:][:64])
    else:
        app = firebase_app()
        if app is None:
            raise HTTPException(503, "Login isn't configured on the server (set FIREBASE_PROJECT_ID)")
        try:
            claims = fb_auth.verify_id_token(token, app=app, clock_skew_seconds=10)
        except (fb_auth.ExpiredIdTokenError, fb_auth.RevokedIdTokenError):
            raise HTTPException(401, "Session expired, please log in again")
        except Exception as e:
            log.warning("Login rejected: %s: %s", type(e).__name__, e)
            raise HTTPException(401, "Invalid login")
        user = User(uid=claims["uid"], phone=claims.get("phone_number", ""), email=claims.get("email", ""))

    db.claim_legacy_data(user.uid)
    return user


def delete_firebase_user(uid: str) -> None:
    if uid.startswith("dev-") or not has_service_account():
        return
    try:
        fb_auth.delete_user(uid, app=firebase_app())
    except fb_auth.UserNotFoundError:
        pass


if DEV_MODE:
    log.warning("AUTH_DEV_MODE is on: anyone can log in as anyone. Local testing only.")
