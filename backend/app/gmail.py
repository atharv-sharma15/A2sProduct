"""Gmail: connect a creator's Gmail (send permission only) and send emails from it.

Setup (backend/.env), from a Google Cloud "Web application" OAuth client with Gmail API enabled:
  GOOGLE_CLIENT_ID=...
  GOOGLE_CLIENT_SECRET=...
  GOOGLE_REDIRECT_URI=http://localhost:8001/api/gmail/callback   # must match the OAuth client exactly
  FRONTEND_URL=http://localhost:3000                              # where web users return after connecting
  APP_SCHEME=app.a2s.creator                                      # Android app deep link scheme
  TOKEN_ENCRYPTION_KEY=...                                        # Fernet key; auto-created locally if unset

Scopes: gmail.send (send only: we can never read the inbox) plus openid/email to learn which
address was connected.
"""

import base64
import logging
import os
import secrets
from email.message import EmailMessage
from email.utils import formataddr
from pathlib import Path

import requests
from cryptography.fernet import Fernet, InvalidToken
from google.auth.exceptions import RefreshError
from google.auth.transport.requests import AuthorizedSession, Request
from google.oauth2 import id_token
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow

from . import db

log = logging.getLogger(__name__)

# Google may return the scopes in a different order or add ones granted earlier; don't treat that as an error.
os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")

SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send"
SCOPES = ["openid", "https://www.googleapis.com/auth/userinfo.email", SEND_SCOPE]
TOKEN_URI = "https://oauth2.googleapis.com/token"

CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")
CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "")
REDIRECT_URI = os.getenv("GOOGLE_REDIRECT_URI", "http://localhost:8001/api/gmail/callback")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")
APP_SCHEME = os.getenv("APP_SCHEME", "app.a2s.creator")


class GmailNotConnected(Exception):
    pass


class GmailSendError(Exception):
    pass


def configured() -> bool:
    return bool(CLIENT_ID and CLIENT_SECRET)


# ---- refresh tokens are encrypted at rest ----

_fernet: Fernet | None = None


def _cipher() -> Fernet:
    global _fernet
    if _fernet is None:
        key = os.getenv("TOKEN_ENCRYPTION_KEY")
        if not key and db.IS_POSTGRES:
            raise RuntimeError("Set TOKEN_ENCRYPTION_KEY (see README): a key file wouldn't survive restarts here")
        if not key:
            path = Path(db.DB_PATH).parent / "token_key"
            if not path.exists():
                path.write_text(Fernet.generate_key().decode())
                path.chmod(0o600)
            key = path.read_text().strip()
        _fernet = Fernet(key.encode())
    return _fernet


def _client_config() -> dict:
    return {
        "web": {
            "client_id": CLIENT_ID,
            "client_secret": CLIENT_SECRET,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": TOKEN_URI,
            "redirect_uris": [REDIRECT_URI],
        }
    }


# ---- connect ----

def authorization_url(uid: str, platform: str, login_hint: str = "") -> str:
    flow = Flow.from_client_config(_client_config(), scopes=SCOPES, redirect_uri=REDIRECT_URI)
    state = secrets.token_urlsafe(32)
    params = {"state": state, "prompt": "consent", "access_type": "offline"}
    if login_hint:
        params["login_hint"] = login_hint
    url, _ = flow.authorization_url(**params)
    db.save_oauth_state(state, uid, flow.code_verifier or "", platform)
    return url


def return_url(platform: str, status: str) -> str:
    """Where to send the user after Google's consent screen."""
    if platform == "android":
        return f"{APP_SCHEME}://gmail?status={status}"
    return f"{FRONTEND_URL}/?gmail={status}"


def handle_callback(code: str, state: str) -> tuple[str, str]:
    """Finish connecting. Returns (platform, status) where status is connected | missing_scope | error."""
    row = db.pop_oauth_state(state)
    if not row:
        return "web", "expired"
    platform = row["platform"]
    try:
        flow = Flow.from_client_config(
            _client_config(), scopes=SCOPES, redirect_uri=REDIRECT_URI, code_verifier=row["code_verifier"] or None
        )
        flow.fetch_token(code=code)
        creds = flow.credentials
        granted = set((flow.oauth2session.token or {}).get("scope", []) or [])
        if SEND_SCOPE not in granted:
            return platform, "missing_scope"  # user unticked "Send email on your behalf"
        if not creds.refresh_token:
            return platform, "error"
        info = id_token.verify_oauth2_token(creds.id_token, Request(), CLIENT_ID)
        db.save_gmail_account(row["user_id"], info.get("email", ""), _cipher().encrypt(creds.refresh_token.encode()).decode())
        return platform, "connected"
    except Exception:
        log.exception("Gmail connect failed")
        return platform, "error"


def status(uid: str) -> tuple[bool, str | None]:
    acc = db.get_gmail_account(uid)
    return (True, acc["email"]) if acc else (False, None)


def _credentials(uid: str) -> Credentials:
    acc = db.get_gmail_account(uid)
    if not acc:
        raise GmailNotConnected()
    try:
        refresh = _cipher().decrypt(acc["refresh_token"].encode()).decode()
    except InvalidToken:
        db.delete_gmail_account(uid)
        raise GmailNotConnected()
    return Credentials(
        token=None, refresh_token=refresh, token_uri=TOKEN_URI,
        client_id=CLIENT_ID, client_secret=CLIENT_SECRET, scopes=[SEND_SCOPE],
    )


def disconnect(uid: str) -> None:
    acc = db.get_gmail_account(uid)
    if not acc:
        return
    try:
        refresh = _cipher().decrypt(acc["refresh_token"].encode()).decode()
        requests.post("https://oauth2.googleapis.com/revoke", params={"token": refresh}, timeout=10)
    except Exception:
        log.warning("Couldn't revoke Gmail token (deleting it anyway)")
    db.delete_gmail_account(uid)


# ---- send ----

def send(uid: str, from_name: str, to: str, subject: str, body: str) -> tuple[str, str, str]:
    """Send from the user's Gmail. Returns (from_email, message_id, thread_id)."""
    creds = _credentials(uid)
    _, from_email = status(uid)

    msg = EmailMessage()
    msg["From"] = formataddr((from_name, from_email or ""))
    msg["To"] = to
    msg["Subject"] = " ".join(subject.split())  # no line breaks in headers
    msg.set_content(body)
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode()

    session = AuthorizedSession(creds)
    try:
        r = session.post(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", json={"raw": raw}, timeout=20
        )
    except RefreshError:
        db.delete_gmail_account(uid)  # access was revoked from the Google account
        raise GmailNotConnected()
    if r.status_code in (401, 403):
        log.warning("Gmail send refused (%s): %s", r.status_code, r.text[:300])
        raise GmailSendError("Gmail refused to send. Try reconnecting Gmail.")
    if not r.ok:
        log.warning("Gmail send failed (%s): %s", r.status_code, r.text[:300])
        raise GmailSendError("Gmail couldn't send this email. Please try again.")
    data = r.json()
    return from_email or "", data.get("id", ""), data.get("threadId", "")
