"""The email agent: drafts an email to a brand with Claude, or falls back to a template."""

import json
import logging
from datetime import date
from typing import Optional

import anthropic

from .models import Collab, Draft, EmailIntent, EmailTone, Profile

log = logging.getLogger(__name__)

MODEL = "claude-opus-5-5"

SYSTEM = """You are the email assistant inside an app for content creators (YouTube, Instagram, Facebook) who manage brand collaborations.
You write one email from the creator to a brand contact. The creator will review it and send it from their own Gmail.

Rules:
- Write in the creator's voice, first person, as a real person would write a short business email.
- Keep it short: 80-160 words unless the creator's instruction asks otherwise.
- Use the facts given (amounts, dates, deliverables). Never invent invoice numbers, links, or facts that are not given.
- Payment reminders stay polite and keep the relationship warm; "firm" tone is direct and asks for a specific date, but never rude or threatening.
- Amounts are in Indian Rupees; write them like ₹25,000.
- End with a sign-off using the creator's name (and handle if given).
- The body is plain text with blank lines between paragraphs. No markdown."""

INTENT_TEXT: dict[str, str] = {
    "payment_reminder": "A reminder about a pending or overdue payment.",
    "follow_up": "A general follow-up on the collaboration.",
    "thank_you": "A thank-you after the collaboration (and openness to future work).",
    "custom": "Follow the creator's instruction.",
}

SCHEMA = {
    "type": "object",
    "properties": {"subject": {"type": "string"}, "body": {"type": "string"}},
    "required": ["subject", "body"],
    "additionalProperties": False,
}

_client: Optional[anthropic.Anthropic] = None


def _get_client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        _client = anthropic.Anthropic()
    return _client


def inr(amount: float) -> str:
    """Indian digit grouping: 1,25,000."""
    n = str(int(round(amount or 0)))
    if len(n) <= 3:
        return "₹" + n
    head, tail = n[:-3], n[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return "₹" + ",".join(groups) + "," + tail


def pretty(d: date) -> str:
    return f"{d.day} {d.strftime('%b %Y')}"


def _due_text(c: Collab, today: date) -> str:
    if not c.due_date:
        return "not set"
    days = (c.due_date - today).days
    rel = f"{-days} days overdue" if days < 0 else ("today" if days == 0 else f"in {days} days")
    return f"{pretty(c.due_date)} ({rel})"


def _prompt(c: Collab, p: Profile, intent: str, tone: str, instruction: str, today: date) -> str:
    return f"""Today: {pretty(today)}

Creator: {p.name}{f" ({p.handle})" if p.handle else ""}

Collaboration:
- Brand: {c.brand_name}
- Contact person: {c.contact_name or "unknown"}
- Platform: {c.platform}
- Deliverable: {c.deliverable or "not specified"}
- Amount: {inr(c.amount)}
- Payment due: {_due_text(c, today)}
- Payment status: {c.status}
- Notes: {c.notes or "none"}

Email type: {INTENT_TEXT[intent]}
Tone: {tone}
Creator's instruction: {instruction.strip() or "none"}"""


def template_draft(c: Collab, p: Profile, intent: str, instruction: str, today: date) -> tuple[str, str]:
    hi = f"Hi {c.contact_name or c.brand_name + ' team'},"
    sign = f"\n\nBest regards,\n{p.name}" + (f"\n{p.handle}" if p.handle else "")
    work = f" for the {c.deliverable} on {c.platform}" if c.deliverable else f" on {c.platform}"

    if intent == "payment_reminder":
        late = (c.due_date - today).days if c.due_date else 0
        if c.due_date and late < 0:
            due_line = f"The payment of {inr(c.amount)} was due on {pretty(c.due_date)} and is now {-late} day(s) past due."
        elif c.due_date:
            due_line = f"Just a heads-up that the payment of {inr(c.amount)} is due on {pretty(c.due_date)}."
        else:
            due_line = f"The payment of {inr(c.amount)} is still pending."
        return (
            f"Payment {'overdue' if late < 0 else 'reminder'}: {c.brand_name} x {p.name}",
            f"{hi}\n\nHope you're doing well! I'm writing about our collaboration{work}. {due_line}\n\n"
            f"Could you please share an update on when it will be processed? Happy to resend the invoice or bank details if needed.{sign}",
        )
    if intent == "follow_up":
        return (
            f"Following up: {c.brand_name} collaboration",
            f"{hi}\n\nJust following up on our collaboration{work}. Please let me know if you need anything else "
            f"from my side, or if there are next steps to discuss.{sign}",
        )
    if intent == "thank_you":
        return (
            f"Thank you, {c.brand_name}!",
            f"{hi}\n\nThank you for the smooth collaboration{work}. It was great working with you, and I'd love "
            f"to partner again on future campaigns.{sign}",
        )
    return (
        f"{c.brand_name} x {p.name}",
        f"{hi}\n\n{instruction.strip() or 'I wanted to reach out about our collaboration' + work + '.'}{sign}",
    )


def _fallback(c: Collab, p: Profile, intent: str, instruction: str, today: date, note: str) -> Draft:
    subject, body = template_draft(c, p, intent, instruction, today)
    return Draft(subject=subject, body=body, source="template", note=note)


def draft_email(
    c: Collab, p: Profile, intent: EmailIntent, tone: EmailTone, instruction: str, today: date
) -> Draft:
    try:
        response = _get_client().beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
            system=SYSTEM,
            messages=[{"role": "user", "content": _prompt(c, p, intent, tone, instruction, today)}],
        )
    except anthropic.AuthenticationError:
        return _fallback(c, p, intent, instruction, today, "AI isn't set up yet (no API key), so here's a template instead.")
    except anthropic.RateLimitError:
        return _fallback(c, p, intent, instruction, today, "AI is busy right now, so here's a template instead.")
    except anthropic.APIStatusError as e:
        log.error("Claude API error %s: %s", e.status_code, e.message)
        return _fallback(c, p, intent, instruction, today, "AI drafting failed, so here's a template instead.")
    except anthropic.APIConnectionError as e:
        log.error("Claude connection error: %s", e)
        return _fallback(c, p, intent, instruction, today, "Couldn't reach the AI, so here's a template instead.")
    except Exception as e:  # e.g. no credentials found at client construction
        log.error("Draft error: %s", e)
        return _fallback(c, p, intent, instruction, today, "AI isn't set up yet, so here's a template instead.")

    if response.stop_reason == "refusal":
        return _fallback(c, p, intent, instruction, today, "The AI declined this one, so here's a template instead.")

    text = next((b.text for b in response.content if b.type == "text"), None)
    try:
        data = json.loads(text or "")
        return Draft(subject=data["subject"], body=data["body"], source="ai")
    except (ValueError, KeyError, TypeError):
        log.error("Unparseable draft (stop_reason=%s)", response.stop_reason)
        return _fallback(c, p, intent, instruction, today, "AI returned an unexpected reply, so here's a template instead.")
