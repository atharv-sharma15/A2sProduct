import asyncio
import json
import logging
import os
import secrets
from contextlib import asynccontextmanager
from datetime import date

from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO)

from fastapi import Depends, FastAPI, Header, HTTPException, Response  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import RedirectResponse  # noqa: E402

from . import db, gmail, notify  # noqa: E402
from .auth import User, current_user, delete_firebase_user  # noqa: E402
from .drafting import draft_email  # noqa: E402
from .models import (  # noqa: E402
    Collab, CollabIn, Draft, DraftRequest, FcmToken, GmailAuthRequest, GmailStatus, Profile,
    PushSubscription, SendEmailRequest,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    notify.vapid()  # create the push key pair on first run
    task = asyncio.create_task(notify.reminder_loop()) if notify.REMINDER_LOOP else None
    yield
    if task:
        task.cancel()
    db.close()


app = FastAPI(title="A2S Creator Collabs API", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    # The Android app (Capacitor) loads from https://localhost
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:3000,https://localhost,capacitor://localhost").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


# ---- account ----

@app.get("/api/profile", response_model=Profile | None)
def read_profile(user: User = Depends(current_user)):
    return db.get_profile(user.uid)


@app.put("/api/profile", response_model=Profile)
def write_profile(p: Profile, user: User = Depends(current_user)):
    return db.save_profile(user.uid, p, phone=user.phone)


@app.delete("/api/me", status_code=204)
def delete_account(user: User = Depends(current_user)):
    """Delete the account and all its data (required by Google Play)."""
    gmail.disconnect(user.uid)
    db.delete_user_data(user.uid)
    delete_firebase_user(user.uid)
    return Response(status_code=204)


# ---- collabs ----

@app.get("/api/collabs", response_model=list[Collab])
def read_collabs(user: User = Depends(current_user)):
    return db.list_collabs(user.uid)


@app.post("/api/collabs", response_model=Collab, status_code=201)
def add_collab(data: CollabIn, user: User = Depends(current_user)):
    return db.create_collab(user.uid, data)


@app.put("/api/collabs/{collab_id}", response_model=Collab)
def edit_collab(collab_id: str, data: CollabIn, user: User = Depends(current_user)):
    c = db.update_collab(user.uid, collab_id, data)
    if not c:
        raise HTTPException(404, "Collab not found")
    return c


@app.delete("/api/collabs/{collab_id}", status_code=204)
def remove_collab(collab_id: str, user: User = Depends(current_user)):
    if not db.delete_collab(user.uid, collab_id):
        raise HTTPException(404, "Collab not found")
    return Response(status_code=204)


@app.post("/api/collabs/{collab_id}/emailed", response_model=Collab)
def collab_emailed(collab_id: str, user: User = Depends(current_user)):
    c = db.mark_emailed(user.uid, collab_id)
    if not c:
        raise HTTPException(404, "Collab not found")
    return c


# ---- email agent ----

@app.post("/api/draft", response_model=Draft)
def make_draft(req: DraftRequest, user: User = Depends(current_user)):
    collab = db.get_collab(user.uid, req.collab_id)
    if not collab:
        raise HTTPException(404, "Collab not found")
    profile = db.get_profile(user.uid)
    if not profile:
        raise HTTPException(400, "Set up your profile first")
    return draft_email(collab, profile, req.intent, req.tone, req.instruction, req.today or date.today())


# ---- Gmail (send only) ----

@app.get("/api/gmail/status", response_model=GmailStatus)
def gmail_status(user: User = Depends(current_user)):
    connected, email = gmail.status(user.uid)
    return GmailStatus(connected=connected, email=email, configured=gmail.configured())


@app.post("/api/gmail/auth-url")
def gmail_auth_url(req: GmailAuthRequest, user: User = Depends(current_user)) -> dict:
    if not gmail.configured():
        raise HTTPException(503, "Gmail isn't set up on the server yet")
    profile = db.get_profile(user.uid)
    return {"url": gmail.authorization_url(user.uid, req.platform, profile.email if profile else "")}


@app.get("/api/gmail/callback")
def gmail_callback(code: str = "", state: str = "", error: str = ""):
    """Google redirects here after the consent screen (no login header: the state ties it to the user)."""
    if error or not code:
        row = db.pop_oauth_state(state) if state else None
        platform = row["platform"] if row else "web"
        return RedirectResponse(gmail.return_url(platform, "cancelled"))
    platform, status = gmail.handle_callback(code, state)
    return RedirectResponse(gmail.return_url(platform, status))


@app.post("/api/gmail/disconnect", status_code=204)
def gmail_disconnect(user: User = Depends(current_user)):
    gmail.disconnect(user.uid)
    return Response(status_code=204)


@app.post("/api/gmail/send", response_model=Collab)
def gmail_send(req: SendEmailRequest, user: User = Depends(current_user)):
    collab = db.get_collab(user.uid, req.collab_id)
    if not collab:
        raise HTTPException(404, "Collab not found")
    if not collab.contact_email:
        raise HTTPException(400, "This brand has no email address")
    profile = db.get_profile(user.uid)
    try:
        _, message_id, thread_id = gmail.send(
            user.uid, profile.name if profile else "", collab.contact_email, req.subject, req.body
        )
    except gmail.GmailNotConnected:
        raise HTTPException(409, "Connect your Gmail first")
    except gmail.GmailSendError as e:
        raise HTTPException(502, str(e))
    db.log_email(user.uid, collab.id, collab.contact_email, req.subject, message_id, thread_id)
    return db.mark_emailed(user.uid, collab.id)


# ---- due-date notifications ----

@app.get("/api/push/public-key")
def push_public_key() -> dict:
    return {"publicKey": notify.public_key()}


@app.post("/api/push/subscribe", status_code=201)
async def push_subscribe(sub: PushSubscription, user: User = Depends(current_user)) -> dict:
    db.save_subscription(user.uid, sub.endpoint, json.dumps(sub.model_dump()), "web")
    # Anything already due goes out right away instead of waiting for the next check
    sent = await asyncio.to_thread(notify.check_and_notify)
    return {"ok": True, "sent": sent}


@app.post("/api/push/fcm", status_code=201)
async def push_register_fcm(body: FcmToken, user: User = Depends(current_user)) -> dict:
    """The Android app registers its Firebase Cloud Messaging token here."""
    db.save_subscription(user.uid, body.token, "{}", "fcm")
    sent = await asyncio.to_thread(notify.check_and_notify)
    return {"ok": True, "sent": sent}


@app.api_route("/api/cron/reminders", methods=["GET", "POST"])
async def cron_reminders(authorization: str = Header(default="")) -> dict:
    """Called by a scheduler (e.g. cron-job.org every 10 minutes) with `Authorization: Bearer <CRON_SECRET>`."""
    expected = os.getenv("CRON_SECRET", "").strip()
    if not expected:
        raise HTTPException(404, "Not found")
    # Tolerate copy-paste slips: extra spaces, line breaks, lowercase "bearer"
    scheme, _, given = authorization.strip().partition(" ")
    if scheme.lower() != "bearer" or not secrets.compare_digest(given.strip().encode(), expected.encode()):
        raise HTTPException(401, "Wrong cron secret")
    sent = await asyncio.to_thread(notify.check_and_notify)
    return {"ok": True, "sent": sent}


@app.post("/api/push/test")
async def push_test(user: User = Depends(current_user)) -> dict:
    sent = await asyncio.to_thread(
        notify.send_to_user,
        user.uid,
        {"title": "🔔 Reminders are on", "body": "We'll ping you here when a brand payment is due.", "url": "/"},
    )
    return {"sent": sent}
