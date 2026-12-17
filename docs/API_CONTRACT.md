# A2S: architecture and API contract

As of 2026-12-17 · source of truth: `backend/app/main.py`, `backend/app/models.py`

This is the shared contract between frontend and backend: every endpoint, its parameters, request and
response shapes, and every status code it can return. Change this file in the same commit as any API change.

## Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Conventions for every API](#conventions-for-every-api)
- [API contracts](#api-contracts)
- [Frontend integration notes](#frontend-integration-notes)

## Overview

A2S lets YouTube, Instagram and Facebook creators track brand collabs, get a notification when a payment
falls due, and send a reminder email from their own Gmail that an AI agent drafts. The backend exposes 19
REST endpoints under `/api`.

| Layer | Technology | Where |
| --- | --- | --- |
| Web app | Next.js 16 + Tailwind, static export | `frontend/src` |
| Android app | The same web build wrapped by Capacitor (package `app.a2s.creator`) | `frontend/android` |
| API server | FastAPI (Python), version 2.0.0 | `backend/app/main.py` |
| Database | SQLite (`backend/data.db`); Postgres planned before launch | `backend/app/db.py` |
| Login | Firebase Auth: phone OTP or Google sign-in | `backend/app/auth.py` |
| Email agent | Claude API (`claude-opus-5-5`), with a built-in template fallback | `backend/app/drafting.py` |
| Email sending | Gmail API, `gmail.send` scope only (cannot read the inbox) | `backend/app/gmail.py` |
| Reminders | Background loop every 15 min; Web Push (VAPID) for browsers, Firebase Cloud Messaging for Android | `backend/app/notify.py` |

## Architecture

Both apps call one FastAPI server, which alone talks to Claude, Gmail and the push services.

```mermaid
flowchart TB
    subgraph FE["Frontend · one codebase"]
        WEB["Web app<br/>Next.js 16 + service worker"]
        AND["Android app<br/>Capacitor + FCM token"]
    end

    FB["Firebase Auth<br/>Phone OTP or Google sign-in<br/>Gives the app an ID token"]

    subgraph BE["FastAPI backend · backend/app · port 8001"]
        MAIN["main.py · API routes<br/>19 endpoints under /api"]
        AUTH["auth.py<br/>Verifies the token or returns 401"]
        DB["db.py<br/>All SQL, rows scoped per user"]
        DRAFT["drafting.py<br/>AI email agent, template if AI fails"]
        GM["gmail.py<br/>Connect + send only, token encrypted"]
        NOTIFY["notify.py<br/>Runs every 15 min, finds payments due today or overdue"]
    end

    SQL[("SQLite<br/>backend/data.db<br/>Postgres at launch")]
    CLAUDE["Claude API<br/>claude-opus-5-5<br/>returns subject + body"]
    GAPI["Google Gmail API<br/>OAuth consent once<br/>sends as the creator"]
    PUSH["Web Push + FCM<br/>Browser: VAPID<br/>Android: Firebase"]
    DEV["Creator's device<br/>Tap opens email agent"]

    FE -- "log in" --> FB
    FE <-- "HTTPS + JSON, Authorization: Bearer ID token" --> MAIN
    MAIN --> AUTH
    AUTH -- "verify token" --> FB
    MAIN --> DB
    MAIN --> DRAFT
    MAIN --> GM
    DB -- "read / write" --> SQL
    DRAFT -- "fact sheet" --> CLAUDE
    GM -- "send email" --> GAPI
    NOTIFY -- "notify" --> PUSH
    PUSH --> DEV
```

The web and Android apps never call Claude, Gmail or the push services directly. Every outside call goes
through the FastAPI server, which keeps the Gmail token encrypted and each user's rows separate.

### Main workflow

1. The creator logs in with Firebase (phone OTP or Google); the app gets an ID token and sends it on every API call.
2. The creator sets up a profile and adds collabs (brand, contact, amount, due date).
3. Every 15 minutes `notify.py` finds pending collabs whose due date is today (from 9 am) or past, and pushes
   one notification per due date to the creator's browser and Android devices. Paid collabs and those marked
   "brand replied" are skipped.
4. Tapping the notification opens the email agent for that collab (`/?compose=<collabId>`).
5. `POST /api/draft` sends Claude a fact sheet about the collab; Claude returns a subject and body, or the
   server falls back to a template.
6. The creator edits the draft and sends it: from connected Gmail via `POST /api/gmail/send`, or from their
   own mail app followed by `POST /api/collabs/{collabId}/emailed`.
7. The brand replies to the creator's inbox. Marking the collab "brand replied" pauses reminders; marking it
   paid stops them.

## Conventions for every API

Every request and response body is JSON in camelCase, and every error returns `{"detail": "<message>"}`
that the frontend can show as is.

**Base URL:** `http://localhost:8001` locally (interactive docs at `http://localhost:8001/docs`); the
production https URL goes in the frontend's `NEXT_PUBLIC_API_URL`. From the Android emulator use
`http://10.0.2.2:8001`.

**Headers on every call:**

| Header | Value | When |
| --- | --- | --- |
| `Content-Type` | `application/json` | Every call with a body |
| `Authorization` | `Bearer <Firebase ID token>` | Every route marked Auth = yes |

Get the token with Firebase's `user.getIdToken()` before each call; it expires after 1 hour and the SDK
refreshes it. With `AUTH_DEV_MODE=true` on the backend, `Bearer dev:<any-id>` logs in as that id (local
testing only).

**Naming:** request bodies may use camelCase (`collabId`) or snake_case (`collab_id`); responses are always
camelCase. Dates are `YYYY-MM-DD`; timestamps are ISO 8601 in UTC, such as `2026-12-17T09:30:00+00:00`.
Amounts are numbers in Indian Rupees.

**CORS:** the server allows `http://localhost:3000`, `https://localhost` and `capacitor://localhost` by
default; set `CORS_ORIGINS` (comma-separated) for other origins.

### Error format

All errors except 422 carry one message string:

```json
{ "detail": "Collab not found" }
```

422 (the body failed validation) carries a list, one entry per bad field:

```json
{
  "detail": [
    {
      "type": "string_too_short",
      "loc": ["body", "brandName"],
      "msg": "String should have at least 1 character",
      "input": ""
    }
  ]
}
```

### Status codes used by this API

| Code | Meaning | Returned when |
| --- | --- | --- |
| 200 OK | Success with a body | Reads, updates, draft, send |
| 201 Created | Created, with a body | `POST /api/collabs`, `/api/push/subscribe`, `/api/push/fcm` |
| 204 No Content | Success, empty body | Deletes, Gmail disconnect |
| 307 Temporary Redirect | Browser is sent elsewhere | `GET /api/gmail/callback` only |
| 400 Bad Request | Request is valid but cannot be done yet | No profile before drafting; brand has no email |
| 401 Unauthorized | Missing or bad login token | Any Auth = yes route (messages below) |
| 404 Not Found | The collab id does not exist or belongs to someone else | Collab routes, draft, send |
| 409 Conflict | Gmail is not connected | `POST /api/gmail/send` |
| 422 Unprocessable Entity | Body or field failed validation | Any route with a body or path/query fields |
| 502 Bad Gateway | Gmail refused or failed to send | `POST /api/gmail/send` |
| 503 Service Unavailable | A server feature is not configured | Firebase login or Google OAuth not set up |

**401 messages**, from every Auth = yes route:

| `detail` | Cause | Frontend action |
| --- | --- | --- |
| `Please log in` | No `Authorization` header, or not `Bearer` | Send the user to login |
| `Session expired, please log in again` | Token expired or revoked | Refresh the token once and retry; otherwise login |
| `Invalid login` | Token could not be verified | Send the user to login |

Every Auth = yes route can also return **503** `Login isn't configured on the server (set FIREBASE_PROJECT_ID)`
when the server has no Firebase settings.

## API contracts

Only `GET /api/gmail/callback` takes query parameters; only the collab routes take a path parameter.

| # | Method | Path | Auth | Purpose |
| --- | --- | --- | --- | --- |
| 1 | GET | `/api/health` | no | Server is up |
| 2 | GET | `/api/profile` | yes | Read profile |
| 3 | PUT | `/api/profile` | yes | Create or update profile |
| 4 | DELETE | `/api/me` | yes | Delete account and all data |
| 5 | GET | `/api/collabs` | yes | List collabs |
| 6 | POST | `/api/collabs` | yes | Add a collab |
| 7 | PUT | `/api/collabs/{collabId}` | yes | Edit a collab |
| 8 | DELETE | `/api/collabs/{collabId}` | yes | Delete a collab |
| 9 | POST | `/api/collabs/{collabId}/emailed` | yes | Record an email sent outside the app |
| 10 | POST | `/api/draft` | yes | AI email agent writes a draft |
| 11 | GET | `/api/gmail/status` | yes | Is Gmail connected |
| 12 | POST | `/api/gmail/auth-url` | yes | Start connecting Gmail |
| 13 | GET | `/api/gmail/callback` | no | Google returns here after consent |
| 14 | POST | `/api/gmail/send` | yes | Send a draft from the creator's Gmail |
| 15 | POST | `/api/gmail/disconnect` | yes | Revoke and forget Gmail |
| 16 | GET | `/api/push/public-key` | no | VAPID key for Web Push |
| 17 | POST | `/api/push/subscribe` | yes | Register a browser for reminders |
| 18 | POST | `/api/push/fcm` | yes | Register an Android device for reminders |
| 19 | POST | `/api/push/test` | yes | Send a test notification |

Every Auth = yes route can also return 401 and 503 (see Conventions); they are not repeated below.

### 1. GET /api/health

Checks that the backend is running. No parameters, no body, no login.

**Response 200**

```json
{ "ok": true }
```

### 2. GET /api/profile

Returns the logged-in creator's profile, or `null` when they have not set one up yet (show the profile
setup screen). No parameters, no body.

**Response 200**

```json
{ "name": "Riya Sharma", "email": "riya.creates@gmail.com", "handle": "@riyacreates" }
```

or, before setup: `null`

### 3. PUT /api/profile

Creates or replaces the creator's profile. The phone number is taken from the login token, not the body.

**Request body**

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `name` | string | yes | At least 1 character; used to sign emails |
| `email` | string | no, default `""` | Creator's own Gmail; pre-selects it on the Google consent screen |
| `handle` | string | no, default `""` | Social handle, added under the sign-off |

```json
{ "name": "Riya Sharma", "email": "riya.creates@gmail.com", "handle": "@riyacreates" }
```

**Response 200:** the saved profile, same shape as the request.

| Code | `detail` | When |
| --- | --- | --- |
| 200 | (profile) | Saved |
| 422 | validation list | `name` missing or empty |

### 4. DELETE /api/me

Deletes the account: revokes Gmail, deletes all collabs, devices, email logs and the profile, then deletes
the Firebase user. Required by Google Play. Cannot be undone. No parameters, no body.

| Code | Body | When |
| --- | --- | --- |
| 204 | empty | Account deleted; sign the user out locally |

### The Collab object

Endpoints 5–9 and 14 return this object. Fields marked "input" are what the frontend sends on create and
edit; the server sets the rest.

| Field | Type | Input | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | string (UUID) | no | — | Set by the server |
| `brandName` | string | yes, required | — | At least 1 character |
| `contactName` | string | yes | `""` | Used in the email greeting |
| `contactEmail` | string | yes | `""` | Needed to send from Gmail |
| `contactPhone` | string | yes | `""` | |
| `platform` | enum | yes | `"Instagram"` | `YouTube`, `Instagram`, `Facebook`, `Other` |
| `deliverable` | string | yes | `""` | For example "1 Reel + 3 stories" |
| `amount` | number | yes | `0` | Indian Rupees |
| `dueDate` | string or null | yes | `null` | `YYYY-MM-DD`; drives reminders |
| `status` | enum | yes | `"pending"` | `pending` or `paid` |
| `notes` | string | yes | `""` | Given to the email agent |
| `remindersPaused` | boolean | yes | `false` | `true` = brand replied; stops due-date notifications |
| `createdAt` | string | no | — | UTC timestamp |
| `paidAt` | string or null | no | `null` | Set when `status` becomes `paid`; cleared if it goes back to `pending` |
| `lastEmailedAt` | string or null | no | `null` | Set by endpoints 9 and 14 |

```json
{
  "id": "8b1f2c3e-4d5a-4b6c-9e7f-0a1b2c3d4e5f",
  "brandName": "Acme Skincare",
  "contactName": "Priya",
  "contactEmail": "priya@acme.example",
  "contactPhone": "+91 98765 43210",
  "platform": "Instagram",
  "deliverable": "1 Reel + 3 stories",
  "amount": 25000,
  "dueDate": "2026-12-20",
  "status": "pending",
  "notes": "Invoice sent on 5 Dec",
  "remindersPaused": false,
  "createdAt": "2026-12-01T10:00:00+00:00",
  "paidAt": null,
  "lastEmailedAt": null
}
```

### 5. GET /api/collabs

Lists all of the creator's collabs, newest first. No query parameters: filtering and sorting are done in the
frontend.

**Response 200:** an array of Collab objects; `[]` when there are none.

### 6. POST /api/collabs

Adds a collab. **Request body:** the input fields of the Collab object; only `brandName` is required.

```json
{
  "brandName": "Acme Skincare",
  "contactName": "Priya",
  "contactEmail": "priya@acme.example",
  "platform": "Instagram",
  "deliverable": "1 Reel + 3 stories",
  "amount": 25000,
  "dueDate": "2026-12-20"
}
```

| Code | Body | When |
| --- | --- | --- |
| 201 | the new Collab | Created |
| 422 | validation list | `brandName` empty, unknown `platform` or `status`, bad date, non-numeric `amount` |

### 7. PUT /api/collabs/{collabId}

Edits a collab: mark paid, mark "brand replied" (`remindersPaused: true`), or change any field. **This is a
full replace:** send every input field, because any field left out is reset to its default. The simplest way
is to send the current Collab with your changes. Changing `dueDate` re-arms the notification for the new date.

**Path parameter:** `collabId` (string, required): the collab's `id`.

**Request body:** all input fields of the Collab object (same as endpoint 6).

| Code | Body | When |
| --- | --- | --- |
| 200 | the updated Collab | Saved |
| 404 | `Collab not found` | Unknown id, or it belongs to another user |
| 422 | validation list | Same rules as endpoint 6 |

### 8. DELETE /api/collabs/{collabId}

Deletes a collab. **Path parameter:** `collabId`. No body.

| Code | Body | When |
| --- | --- | --- |
| 204 | empty | Deleted |
| 404 | `Collab not found` | Unknown id, or it belongs to another user |

### 9. POST /api/collabs/{collabId}/emailed

Records that the creator emailed this brand now, for example after sending from their own mail app or
WhatsApp instead of connected Gmail. Sets `lastEmailedAt`. **Path parameter:** `collabId`. No body.

| Code | Body | When |
| --- | --- | --- |
| 200 | the updated Collab | Recorded |
| 404 | `Collab not found` | Unknown id, or it belongs to another user |

### 10. POST /api/draft

The AI email agent: writes a subject and body for one collab in the creator's voice (80–160 words, facts from
the collab only). If Claude is unavailable it still returns 200 with a built-in template and a `note`
explaining why, so the frontend never needs a separate AI-error path.

**Request body**

| Field | Type | Required | Values |
| --- | --- | --- | --- |
| `collabId` | string | yes | A collab `id` |
| `intent` | enum | no, default `payment_reminder` | `payment_reminder`, `follow_up`, `thank_you`, `custom` |
| `tone` | enum | no, default `friendly` | `friendly`, `professional`, `firm` |
| `instruction` | string | no, default `""` | Free-text note from the creator; for `custom` it is the email's content |
| `today` | string or null | no | Client's local date `YYYY-MM-DD`; send it so "days overdue" matches the user's day |

```json
{ "collabId": "8b1f2c3e-4d5a-4b6c-9e7f-0a1b2c3d4e5f", "intent": "payment_reminder", "tone": "friendly", "instruction": "", "today": "2026-12-22" }
```

**Response 200**

| Field | Type | Notes |
| --- | --- | --- |
| `subject` | string | |
| `body` | string | Plain text, blank lines between paragraphs |
| `source` | `"ai"` or `"template"` | Which writer produced it |
| `note` | string or null | Set only when `source` is `template`; show it to the user |

```json
{
  "subject": "Payment reminder: Acme Skincare x Riya Sharma",
  "body": "Hi Priya,\n\nHope you're doing well! ...\n\nBest regards,\nRiya Sharma\n@riyacreates",
  "source": "ai",
  "note": null
}
```

Possible `note` values:

- `AI isn't set up yet (no API key), so here's a template instead.`
- `AI is busy right now, so here's a template instead.`
- `AI drafting failed, so here's a template instead.`
- `Couldn't reach the AI, so here's a template instead.`
- `The AI declined this one, so here's a template instead.`
- `AI returned an unexpected reply, so here's a template instead.`

| Code | `detail` | When |
| --- | --- | --- |
| 200 | (draft) | Draft written by AI or template |
| 400 | `Set up your profile first` | No profile yet (endpoint 3) |
| 404 | `Collab not found` | Unknown `collabId` |
| 422 | validation list | Missing `collabId`, unknown `intent` or `tone`, bad date |

### 11. GET /api/gmail/status

Tells whether the creator's Gmail is connected. Call it on the settings screen and before showing
*Send email*. No parameters.

**Response 200**

| Field | Type | Notes |
| --- | --- | --- |
| `connected` | boolean | `true` = endpoint 14 will work |
| `email` | string or null | The connected Gmail address |
| `configured` | boolean | `false` = the server has no Google OAuth client; hide the Connect button |

```json
{ "connected": true, "email": "riya.creates@gmail.com", "configured": true }
```

### 12. POST /api/gmail/auth-url

Starts connecting Gmail. Returns the Google consent-screen URL; open it in the browser (web) or the system
browser (Android). The link is valid for 15 minutes.

**Request body**

| Field | Type | Required | Values |
| --- | --- | --- | --- |
| `platform` | enum | no, default `web` | `web` or `android`: decides where endpoint 13 sends the user back |

```json
{ "platform": "android" }
```

**Response 200**

```json
{ "url": "https://accounts.google.com/o/oauth2/auth?response_type=code&client_id=...&state=..." }
```

| Code | `detail` | When |
| --- | --- | --- |
| 200 | `{ "url": ... }` | Open this URL |
| 422 | validation list | `platform` not `web` or `android` |
| 503 | `Gmail isn't set up on the server yet` | No Google OAuth client configured |

### 13. GET /api/gmail/callback

Google redirects the browser here after the consent screen; the frontend never calls it directly. No login
header: the `state` value ties it to the user. It saves the encrypted Gmail token and redirects back to the app.

**Query parameters** (all sent by Google)

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `code` | string | no | One-time code to exchange for tokens |
| `state` | string | no | The value issued by endpoint 12 |
| `error` | string | no | Set when the user cancelled or Google refused |

**Response 307**, a redirect to:

- Web: `{FRONTEND_URL}/?gmail=<result>` (default `http://localhost:3000/?gmail=<result>`)
- Android: `app.a2s.creator://gmail?status=<result>`

The frontend reads `<result>` on return and then calls endpoint 11:

| `result` | Meaning | Show the user |
| --- | --- | --- |
| `connected` | Gmail is connected | Success |
| `cancelled` | User cancelled, or no code came back | Nothing, or "Not connected" |
| `missing_scope` | User unticked "Send email on your behalf" | Ask them to try again and keep it ticked |
| `expired` | The link was older than 15 minutes or already used | Ask them to try again |
| `error` | Token exchange failed | Generic error, try again |

### 14. POST /api/gmail/send

Sends the (edited) draft to the collab's `contactEmail` from the creator's Gmail, logs it, and sets
`lastEmailedAt`.

**Request body**

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `collabId` | string | yes | A collab `id` |
| `subject` | string | yes | 1–300 characters |
| `body` | string | yes | 1–20,000 characters, plain text |

```json
{ "collabId": "8b1f2c3e-4d5a-4b6c-9e7f-0a1b2c3d4e5f", "subject": "Payment reminder: Acme Skincare x Riya Sharma", "body": "Hi Priya, ..." }
```

**Response 200:** the updated Collab object, with `lastEmailedAt` set.

| Code | `detail` | When | Frontend action |
| --- | --- | --- | --- |
| 200 | (Collab) | Sent | Show "Sent"; replace the collab in the list |
| 400 | `This brand has no email address` | `contactEmail` is empty | Ask the user to add it |
| 404 | `Collab not found` | Unknown `collabId` | Reload the list |
| 409 | `Connect your Gmail first` | Not connected, or access was revoked in Google | Offer Connect Gmail, or the mail-app fallback |
| 422 | validation list | Empty or too long `subject` / `body` | Fix the field |
| 502 | `Gmail refused to send. Try reconnecting Gmail.` | Google returned 401 or 403 | Offer reconnect |
| 502 | `Gmail couldn't send this email. Please try again.` | Any other Gmail failure | Offer retry |

### 15. POST /api/gmail/disconnect

Revokes the app's Gmail access with Google and deletes the stored token. Safe to call when nothing is
connected. No body.

| Code | Body | When |
| --- | --- | --- |
| 204 | empty | Disconnected |

### 16. GET /api/push/public-key

Returns the server's VAPID public key, which the browser needs for
`pushManager.subscribe({ applicationServerKey })`. No login, no parameters.

**Response 200**

```json
{ "publicKey": "BNc...base64url..." }
```

### 17. POST /api/push/subscribe

Registers a browser for Web Push due-date reminders, then immediately sends any reminders that are already due.

**Request body:** the browser's `PushSubscription.toJSON()`, sent as is.

| Field | Type | Required |
| --- | --- | --- |
| `endpoint` | string | yes |
| `expirationTime` | number or null | no |
| `keys.p256dh` | string | yes |
| `keys.auth` | string | yes |

```json
{ "endpoint": "https://fcm.googleapis.com/fcm/send/...", "expirationTime": null, "keys": { "p256dh": "BOr...", "auth": "k3..." } }
```

**Response 201:** `sent` = notifications delivered right away.

```json
{ "ok": true, "sent": 1 }
```

| Code | Body | When |
| --- | --- | --- |
| 201 | `{ ok, sent }` | Registered |
| 422 | validation list | Missing `endpoint` or `keys` |

### 18. POST /api/push/fcm

The Android app registers its Firebase Cloud Messaging token here, then any reminders already due are sent.

**Request body**

```json
{ "token": "fcm-device-token..." }
```

| Code | Body | When |
| --- | --- | --- |
| 201 | `{ "ok": true, "sent": 0 }` | Registered |
| 422 | validation list | Missing `token` |

### 19. POST /api/push/test

Sends a test notification ("Reminders are on") to all of the creator's registered devices. No body.

**Response 200:** `sent` = devices reached; `0` means no device is registered or delivery failed.

```json
{ "sent": 2 }
```

### Notification payload (pushed by the server)

Not an endpoint: this is what the service worker (`public/sw.js`) or the Android app receives when a payment
falls due. Tapping it should open `url`, which starts the email agent for that collab.

```json
{
  "title": "Payment overdue: Acme Skincare",
  "body": "₹25,000 from Priya was due on 20 Dec 2026. Tap to send a reminder.",
  "collabId": "8b1f2c3e-4d5a-4b6c-9e7f-0a1b2c3d4e5f",
  "url": "/?compose=8b1f2c3e-4d5a-4b6c-9e7f-0a1b2c3d4e5f"
}
```

## Frontend integration notes

The client in `frontend/src/lib/api.ts` already wraps every endpoint above: it adds the token, parses JSON,
and throws `ApiError(detail, status)` on any non-2xx response.

**Set `NEXT_PUBLIC_API_URL`.** `api.ts` falls back to `http://localhost:8000`, but the backend runs on port
8001, so the app fails without this variable.

**Call order for a new user**

1. Log in with Firebase (phone OTP or Google), then `GET /api/profile`.
2. If it returns `null`, show profile setup and `PUT /api/profile`.
3. `GET /api/collabs` for the home screen; `POST` / `PUT` / `DELETE` as the user edits.
4. Turn on reminders: web calls `GET /api/push/public-key`, subscribes, then `POST /api/push/subscribe`;
   Android sends its FCM token to `POST /api/push/fcm`.
5. To email a brand: `POST /api/draft` → the user edits → `POST /api/gmail/send` if `GET /api/gmail/status`
   says `connected`, otherwise open the mail app and then `POST /api/collabs/{collabId}/emailed`.

**Handling errors**

- Show `detail` from 400, 404, 409 and 502 directly; the messages are written for users.
- On 401, refresh the Firebase token once and retry; if it fails again, go to login.
- On 422, map each `loc` to its form field and show `msg` under it.
- On 409 from send, offer *Connect Gmail* (endpoint 12) and the mail-app fallback.
- On 503, hide the feature (Gmail connect) or show "Server not configured".

**Gmail connect on Android:** register the deep link `app.a2s.creator://gmail` and read its `status` query
value when the app reopens.

**Edit = full object:** for `PUT /api/collabs/{collabId}`, send the whole collab with the change applied,
never only the changed field.
