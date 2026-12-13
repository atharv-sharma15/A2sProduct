from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Platform = Literal["YouTube", "Instagram", "Facebook", "Other"]
PaymentStatus = Literal["pending", "paid"]
EmailIntent = Literal["payment_reminder", "follow_up", "thank_you", "custom"]
EmailTone = Literal["friendly", "professional", "firm"]


class CamelModel(BaseModel):
    """JSON uses camelCase to match the frontend; Python uses snake_case."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Profile(CamelModel):
    name: str = Field(min_length=1)
    email: str = ""  # creator's own Gmail: opens compose in the right account
    handle: str = ""


class CollabIn(CamelModel):
    brand_name: str = Field(min_length=1)
    contact_name: str = ""
    contact_email: str = ""
    contact_phone: str = ""
    platform: Platform = "Instagram"
    deliverable: str = ""
    amount: float = 0
    due_date: Optional[date] = None
    status: PaymentStatus = "pending"
    notes: str = ""
    reminders_paused: bool = False  # the brand replied: stop due-date reminders


class Collab(CollabIn):
    id: str
    created_at: str
    paid_at: Optional[str] = None
    last_emailed_at: Optional[str] = None


class DraftRequest(CamelModel):
    collab_id: str
    intent: EmailIntent = "payment_reminder"
    tone: EmailTone = "friendly"
    instruction: str = ""
    today: Optional[date] = None  # client's local date; defaults to server date


class Draft(CamelModel):
    subject: str
    body: str
    source: Literal["ai", "template"]
    note: Optional[str] = None


class PushKeys(BaseModel):
    p256dh: str
    auth: str


class PushSubscription(BaseModel):
    """The browser's PushSubscription.toJSON() shape."""

    endpoint: str
    expirationTime: Optional[float] = None
    keys: PushKeys


class FcmToken(BaseModel):
    token: str


class GmailStatus(CamelModel):
    connected: bool
    email: Optional[str] = None
    configured: bool = True  # False when the server has no Google OAuth client set up


class GmailAuthRequest(CamelModel):
    platform: Literal["web", "android"] = "web"


class SendEmailRequest(CamelModel):
    collab_id: str
    subject: str = Field(min_length=1, max_length=300)
    body: str = Field(min_length=1, max_length=20000)
