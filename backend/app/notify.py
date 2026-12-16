"""Due-date reminders sent as browser push notifications (Web Push + VAPID).

A check runs every CHECK_INTERVAL_SECONDS in the background, and/or whenever a scheduler (e.g. cron-job.org)
calls POST /api/cron/reminders: free hosts sleep, so production relies on the scheduler. When a pending collab's payment due date has
arrived (from NOTIFY_FROM_HOUR local time on the due day, or any time once it's overdue), every
device of that collab's owner gets a notification: browsers through Web Push, the Android app
through Firebase Cloud Messaging (needs FIREBASE_SERVICE_ACCOUNT). Tapping it opens the email agent
for that collab. Each collab is notified once per due date; changing the due date re-arms it.
Collabs whose reminders are paused (brand replied) or that are paid are skipped.
"""

import asyncio
import base64
import json
import logging
import os
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from cryptography.hazmat.primitives import serialization
from firebase_admin import messaging
from py_vapid import Vapid02
from pywebpush import WebPushException, webpush

from . import auth, db
from .drafting import inr, pretty

log = logging.getLogger(__name__)

KEY_PATH = Path(os.getenv("VAPID_KEY_PATH", db.DB_PATH.parent / "vapid_private.pem"))
# On hosts without a lasting disk, give the key as a setting (see README) so it survives restarts
VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "").strip()
# Contact for the push services (required by the Web Push spec). Set it to your own address in production.
VAPID_SUBJECT = os.getenv("VAPID_SUBJECT", "mailto:admin@example.com")
CHECK_INTERVAL_SECONDS = int(os.getenv("CHECK_INTERVAL_SECONDS", "900"))
NOTIFY_FROM_HOUR = int(os.getenv("NOTIFY_FROM_HOUR", "9"))
# Due dates and NOTIFY_FROM_HOUR are read in this timezone (servers usually run on UTC)
TIMEZONE = ZoneInfo(os.getenv("APP_TIMEZONE", "Asia/Kolkata"))
REMINDER_LOOP = os.getenv("REMINDER_LOOP", "true").lower() == "true"

_vapid: Vapid02 | None = None


def vapid() -> Vapid02:
    """Load the server's VAPID key pair, creating it on first run."""
    global _vapid
    if _vapid is None:
        if VAPID_PRIVATE_KEY:
            _vapid = Vapid02.from_string(VAPID_PRIVATE_KEY)
        elif KEY_PATH.exists():
            _vapid = Vapid02.from_file(str(KEY_PATH))
        elif db.IS_POSTGRES:
            raise RuntimeError("Set VAPID_PRIVATE_KEY (see README): a key file wouldn't survive restarts here")
        else:
            _vapid = Vapid02()
            _vapid.generate_keys()
            _vapid.save_key(str(KEY_PATH))
            log.info("Created VAPID key at %s", KEY_PATH)
    return _vapid


def public_key() -> str:
    """The applicationServerKey browsers need to subscribe (base64url, uncompressed EC point)."""
    raw = vapid().public_key.public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _send_fcm(token: str, payload: dict) -> bool:
    if not auth.has_service_account():
        log.warning("Can't notify the Android app: FIREBASE_SERVICE_ACCOUNT isn't set")
        return False
    msg = messaging.Message(
        token=token,
        notification=messaging.Notification(title=payload["title"], body=payload["body"]),
        data={k: str(v) for k, v in payload.items() if v is not None},
        android=messaging.AndroidConfig(
            priority="high",
            notification=messaging.AndroidNotification(channel_id="reminders", tag=payload.get("collabId")),
        ),
    )
    try:
        messaging.send(msg, app=auth.firebase_app())
        return True
    except (messaging.UnregisteredError, messaging.SenderIdMismatchError):
        db.delete_subscription(token)  # app uninstalled or token replaced
    except Exception as e:
        log.warning("FCM push failed: %s", e)
    return False


def send_to_user(uid: str, payload: dict) -> int:
    """Push to every device of one user. Returns how many deliveries succeeded."""
    sent = 0
    for endpoint, data, kind in db.list_subscriptions(uid):
        if kind == "fcm":
            sent += _send_fcm(endpoint, payload)
            continue
        try:
            webpush(
                subscription_info=json.loads(data),
                data=json.dumps(payload),
                vapid_private_key=vapid(),
                vapid_claims={"sub": VAPID_SUBJECT},
                ttl=24 * 3600,
                timeout=10,
            )
            sent += 1
        except WebPushException as e:
            status = e.response.status_code if e.response is not None else None
            if status in (404, 410):  # browser unsubscribed: forget it
                db.delete_subscription(endpoint)
            else:
                log.warning("Push failed (%s): %s", status, e)
        except Exception as e:  # network errors etc.
            log.warning("Push failed: %s", e)
    return sent


def _payload(c: db.Collab, today: date) -> dict:
    who = f" from {c.contact_name}" if c.contact_name else ""
    if c.due_date == today:
        title = f"💸 Payment due today: {c.brand_name}"
        body = f"{inr(c.amount)}{who} is due today. Tap to send a reminder."
    else:
        title = f"⚠️ Payment overdue: {c.brand_name}"
        body = f"{inr(c.amount)}{who} was due on {pretty(c.due_date)}. Tap to send a reminder."
    return {"title": title, "body": body, "collabId": c.id, "url": f"/?compose={c.id}"}


def check_and_notify(now: datetime | None = None) -> int:
    """Notify for every collab whose due date has arrived. Returns notifications sent."""
    now = now or datetime.now(TIMEZONE)
    today = now.date()
    count = 0
    for uid, c in db.collabs_needing_notification(today.isoformat()):
        if c.due_date == today and now.hour < NOTIFY_FROM_HOUR:
            continue  # don't ping at midnight; wait for the morning
        # No devices yet: stays un-notified, so it goes out once they turn reminders on
        if send_to_user(uid, _payload(c, today)):
            db.mark_notified(c.id, c.due_date.isoformat())
            count += 1
    return count


async def reminder_loop() -> None:
    while True:
        try:
            n = await asyncio.to_thread(check_and_notify)
            if n:
                log.info("Sent %d due-date notification(s)", n)
        except Exception:
            log.exception("Reminder check failed")
        await asyncio.sleep(CHECK_INTERVAL_SECONDS)
