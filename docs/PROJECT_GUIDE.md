# CreatorAI: The Complete Project Guide

> One document explaining **everything** about the project: what it does, how every part works, every API request and response, the database, security, deployment, and the interview questions for each section with answers.
>
> **How to read it:** each section starts with a simple explanation, then the details, then **"Interview questions"** with answers you can say out loud.

---

## Table of contents

1. [The project in one minute](#1-the-project-in-one-minute)
2. [Features (what a user can do)](#2-features-what-a-user-can-do)
3. [Tech stack and why each was chosen](#3-tech-stack-and-why-each-was-chosen)
4. [Architecture: the big picture](#4-architecture-the-big-picture)
5. [Folder structure](#5-folder-structure)
6. [The life of one request (end to end)](#6-the-life-of-one-request-end-to-end)
7. [Authentication (login)](#7-authentication-login)
8. [API reference: every request and response](#8-api-reference-every-request-and-response)
9. [Database](#9-database)
10. [The AI email agent](#10-the-ai-email-agent)
11. [Gmail integration (OAuth 2.0)](#11-gmail-integration-oauth-20)
12. [Reminders: push notifications and cron](#12-reminders-push-notifications-and-cron)
13. [Frontend](#13-frontend)
14. [Security](#14-security)
15. [Deployment](#15-deployment)
16. [Configuration (environment variables)](#16-configuration-environment-variables)
17. [Performance, scaling, rate limiting and caching](#17-performance-scaling-rate-limiting-and-caching)
18. [Bugs I fixed (stories for interviews)](#18-bugs-i-fixed-stories-for-interviews)
19. [Limitations and future improvements](#19-limitations-and-future-improvements)
20. [Kubernetes (learning setup)](#20-kubernetes-learning-setup)
21. [Numbers to remember](#21-numbers-to-remember)
22. [Glossary](#22-glossary)
23. [Final revision: top 25 questions](#23-final-revision-top-25-questions)

---

## 1. The project in one minute

**The problem:** Creators on YouTube, Instagram and Facebook do paid deals with brands ("post a reel for ₹20,000"). Brands often pay late. Creators track this in notes or spreadsheets, forget due dates, and feel awkward writing payment-reminder emails.

**The solution, CreatorAI:**
1. The creator saves every brand deal: brand, contact, amount, due date.
2. When a payment is due, they get a **push notification** on their phone or browser.
3. Tapping it opens an **AI email agent** that writes a polite reminder email from the deal's real details.
4. They send it **from their own Gmail in one tap**, or by WhatsApp or their mail app.
5. They mark the deal **paid** when the money arrives.

**The 30-second pitch (memorise this):**
> "CreatorAI helps content creators get paid on time for brand deals. Creators track each deal, get a push notification when a payment is due, and an AI agent drafts a polite reminder email they can send from their own Gmail in one tap. The frontend is Next.js on Vercel, the backend is FastAPI in Python on Render, the database is PostgreSQL on Neon, login is Firebase, emails go through the Gmail API with OAuth 2.0, and the drafts come from the Claude API, with a template fallback so it never fails."

### Interview questions

**Q: Why did you build this?**
A: Creators lose money and time chasing late brand payments. There was no simple tool that tracks deals *and* helps write the follow-up email. I wanted to solve a real problem end to end: frontend, backend, database, AI, third-party APIs and deployment.

**Q: Who is the user?**
A: Small and mid-size creators in India who manage their own brand deals without a manager. That's why amounts are in rupees with Indian digit grouping (₹1,25,000) and times use Indian time (IST).

---

## 2. Features (what a user can do)

| Feature | What happens |
|---|---|
| Landing page | Logged-out web visitors see a landing page, then "Get started" opens login |
| Login | Google sign-in (phone OTP is built but behind a flag) |
| Profile | Name, Gmail address, social handle. Used to sign emails |
| Deals ("collabs") | Add, edit, delete. Fields: brand, contact name, email, phone, platform, deliverable, amount, due date, status, notes |
| Status | `pending` or `paid`. "Overdue" is **calculated** (pending + due date in the past), not stored |
| Dashboard | Totals for pending, overdue and paid, plus filters |
| AI email agent | Pick a type (payment reminder, follow-up, thank you, custom) and a tone (friendly, professional, firm), and get a draft |
| Send | 1) One tap via the Gmail API, 2) Gmail compose or mail app, 3) WhatsApp |
| Reminders | Push notification when a deal is due or overdue, sent once per due date |
| Pause reminders | "Brand replied" stops reminders for that deal |
| Account deletion | Deletes all data, disconnects Gmail, deletes the login |
| Android app | The same web app wrapped with Capacitor |

---

## 3. Tech stack and why each was chosen

| Layer | Technology | Why |
|---|---|---|
| Frontend | **Next.js 16 + React 19 + TypeScript** | Component-based UI, TypeScript catches bugs, static export works on Vercel *and* inside the Android app |
| Styling | **Tailwind CSS v4** | Fast styling with utility classes, small CSS output |
| Backend | **FastAPI (Python)** | Automatic validation (Pydantic), automatic API docs at `/docs`, fast, and Python is good for AI work |
| Database | **PostgreSQL on Neon** | Reliable relational database. Neon is managed, has a free tier and scales to zero |
| Local database | **SQLite** | No setup for development. Same code, chosen by an environment variable |
| Login | **Firebase Authentication** | Secure Google and phone login without building passwords or OTP myself |
| AI | **Claude API (Anthropic)** | Writes natural, polite emails. Structured output gives reliable JSON |
| Email | **Gmail API + OAuth 2.0** | Emails come from the creator's *own* address, so brands trust them more than a no-reply address |
| Notifications | **Web Push (VAPID)** for browsers, **FCM** for Android | Standard and free |
| Scheduler | **cron-job.org** | Free hosting sleeps, so an outside service triggers reminders |
| Hosting | **Vercel** (frontend), **Render** (backend) | Free tiers, auto-deploy from GitHub |
| Mobile | **Capacitor** | Reuse the web app as an Android app, with no separate codebase |

### Interview questions

**Q: Why FastAPI and not Django or Flask?**
A: Django is heavy and comes with things I didn't need (templates, an admin panel, its own ORM). Flask is minimal but needs extra libraries for validation and docs. FastAPI gives request validation with Pydantic, automatic Swagger docs, type hints and async support out of the box. That's a good fit for a JSON API.

**Q: Why PostgreSQL and not MongoDB?**
A: My data is relational and structured: users have deals, deals have emails. I need filters like "pending deals due before today", plus transactions. SQL handles that naturally. There's no need for a flexible schema.

**Q: Why use both SQLite and Postgres?**
A: SQLite needs zero setup for local development. Production needs Postgres because the server has no lasting disk and you need a real database server. The code writes SQL once, and a small wrapper makes it work on both.

**Q: Why Firebase for login instead of your own?**
A: Login is security-critical: password hashing, OTP delivery, token signing, account recovery. Firebase does it safely and for free, so I could focus on the product. My backend only *verifies* Firebase tokens.

---

## 4. Architecture: the big picture

```
                 ┌──────────────────────────────┐
                 │  User (phone / laptop / app) │
                 └───────────────┬──────────────┘
                                 │
                 ┌───────────────▼──────────────┐
                 │  FRONTEND: Next.js (static)  │   Vercel CDN  /  Android app (Capacitor)
                 │  screens, forms, buttons     │
                 └───┬──────────────────────┬───┘
          1. login   │                      │  2. API calls (JSON over HTTPS)
                     ▼                      │     header: Authorization: Bearer <Firebase ID token>
            ┌─────────────────┐             │
            │ Firebase Auth   │             ▼
            │ (Google / OTP)  │   ┌───────────────────────────────┐
            └─────────────────┘   │  BACKEND: FastAPI (Render)    │
                                  │  verify token → validate →    │
                                  │  run logic → query database   │
                                  └──┬───────┬───────┬────────┬───┘
                                     │       │       │        │
                         ┌───────────▼┐ ┌────▼────┐ ┌▼──────┐ ┌▼─────────────────┐
                         │ PostgreSQL │ │ Gmail   │ │Claude │ │ Web Push / FCM   │
                         │   (Neon)   │ │  API    │ │  API  │ │ (notifications)  │
                         └────────────┘ └─────────┘ └───────┘ └──────────────────┘
                                     ▲
       cron-job.org ── every 10 min ─┘  POST /api/cron/reminders  (secret header)
```

**The key idea:** the frontend only shows screens. **All important decisions happen on the backend**, because the user can change anything that runs on their own device. The backend is the only trusted place.

**It's a "3-tier" architecture:**
1. **Presentation tier:** the frontend (Next.js).
2. **Logic tier:** the backend (FastAPI).
3. **Data tier:** the database (Postgres).

### Interview questions

**Q: Explain your architecture.**
A: It's a three-tier app. A Next.js frontend is exported as static files and served from Vercel's CDN, and the same files run inside the Android app. It talks to a FastAPI backend on Render over HTTPS with JSON. Every request carries a Firebase ID token, which the backend verifies. The backend stores data in Postgres on Neon, sends email through the Gmail API, drafts emails with the Claude API, and sends push notifications. cron-job.org calls a protected endpoint every 10 minutes to trigger due-date reminders.

**Q: Why is the frontend static instead of server-rendered?**
A: Two reasons. First, the same build must run inside the Android app, which has no server. Second, static files on a CDN are fast and free. All dynamic data comes from the API.

**Q: Is it a monolith or microservices?**
A: The backend is a **modular monolith**: one deployable service, split into modules (auth, db, gmail, drafting, notify). At this size, microservices would add network calls, deployments and complexity with no benefit. The clear modules mean I could split it later if needed.

---

## 5. Folder structure

```
A2sProduct/
├── backend/                  FastAPI server (Python)
│   ├── app/
│   │   ├── main.py           all API routes (endpoints), CORS, startup/shutdown
│   │   ├── auth.py           verifies Firebase tokens → current_user
│   │   ├── models.py         Pydantic models: request/response shapes + validation
│   │   ├── db.py             database: schema, connection pool, every SQL query
│   │   ├── drafting.py       the AI email agent (Claude + template fallback)
│   │   ├── gmail.py          Gmail OAuth connect, encrypted tokens, sending
│   │   ├── notify.py         push notifications (Web Push + FCM), reminder check
│   │   └── keys.py           prints new secrets: python -m app.keys
│   ├── requirements.txt      Python libraries
│   ├── .env.example          list of settings (real .env is never committed)
│   └── Dockerfile            container image (for the Kubernetes lab)
├── frontend/                 Next.js app
│   ├── src/app/              pages: / (the app), /privacy, /terms, global CSS
│   ├── src/components/       screens: Landing, Login, Home, CollabForm, CollabDetail,
│   │                         EmailAgent, Settings, ProfileSetup, Onboarding, ui (shared)
│   ├── src/lib/              logic: api.ts (calls backend), auth.ts (Firebase),
│   │                         store.ts (app state), push.ts, gmailConnect.ts, format.ts, types.ts
│   ├── public/sw.js          service worker: shows push notifications
│   └── android/              Capacitor Android project
├── k8s/                      Kubernetes learning setup
├── render.yaml               backend deployment config for Render
└── docs/PROJECT_GUIDE.md     this file
```

**Separation of concerns:** routes (`main.py`) don't contain SQL. SQL lives only in `db.py`. External services each have their own file. That keeps each file focused on one job and easy to test.

---

## 6. The life of one request (end to end)

**Example: the creator adds "Myntra, ₹20,000, due 25 Dec".**

```
Browser                       Firebase           Backend (FastAPI)                 Postgres
   │ 1. user taps Save            │                     │                              │
   │── 2. get ID token ──────────►│                     │                              │
   │◄──────── token (JWT) ────────│                     │                              │
   │── 3. POST /api/collabs  + Authorization: Bearer <token> ──►│                      │
   │                              │   4. verify token signature (Google public keys)  │
   │                              │      → uid = "abc123"                              │
   │                              │   5. Pydantic validates the JSON body              │
   │                              │   6. INSERT INTO collabs (..., user_id) ──────────►│
   │                              │   7. SELECT the new row  ◄─────────────────────────│
   │◄── 8. 201 Created + the saved deal as JSON ───────────────│                       │
   │ 9. screen shows the new deal │                     │                              │
```

Step by step:
1. The user fills the form and taps **Save**.
2. The frontend asks the Firebase SDK for the user's **ID token**, a signed JWT that refreshes automatically every hour.
3. `api.ts` sends `POST /api/collabs` with the JSON body and the header `Authorization: Bearer <token>`.
4. FastAPI runs the dependency `current_user` (in `auth.py`). It checks the token's **signature, expiry and project**, then reads the `uid`. A bad token stops here with **401**.
5. **Pydantic** checks the body against `CollabIn`: `brandName` is required, `amount` must be a number, `platform` must be one of the allowed values. Bad data stops here with **422**.
6. `db.create_collab` makes a UUID and runs a **parameterized** `INSERT` with `user_id = uid`.
7. It reads the row back and turns it into a `Collab` model.
8. FastAPI returns **201** with the deal as JSON (camelCase keys).
9. React updates the list.

**Why this matters:** if you can explain this flow, you can answer most "how does your app work" questions. Every endpoint follows the same pattern: **authenticate → validate → authorize (scope to the user) → act → respond**.

---

## 7. Authentication (login)

### Simple explanation
Firebase is like a passport office. It checks who you are (Google account or phone OTP) and gives you a **signed passport, the ID token**. My backend is the border guard. It doesn't call the passport office each time; it just checks the passport's **signature** with Google's public keys. If the signature is valid and the token isn't expired, it trusts the `uid` inside.

### How it works in the code
- **Frontend (`lib/auth.ts`):** sign in with Google (popup in the browser, native screen in Android) or phone OTP. `idToken()` returns a fresh token, and `api.ts` adds it to every request.
- **Backend (`auth.py`), the `current_user` dependency:**
  1. Reads the `Authorization` header and expects `Bearer <token>`. If it's missing: **401 "Please log in"**.
  2. `fb_auth.verify_id_token(token, clock_skew_seconds=10)` checks the signature with Google's public keys (cached), the expiry, the audience (my Firebase project) and the issuer.
  3. An expired token gives **401 "Session expired, please log in again"**. Any other failure gives **401 "Invalid login"**.
  4. It returns `User(uid, phone, email)` from the token's claims.
- **Firebase Admin needs only the project ID** to verify tokens (no service account). The service account is needed only for Android push (FCM) and deleting Firebase users.
- **Dev mode** (`AUTH_DEV_MODE=true`) accepts `Bearer dev:alice` for local testing. It's always off in production, and the server logs a warning when it's on.

### What's in a Firebase ID token (a JWT)
A JWT has 3 parts: `header.payload.signature`.
- **header:** the algorithm (RS256) and which key signed it.
- **payload (claims):** `uid` (as `sub`), `email` or `phone_number`, `iss` (issuer), `aud` (project), `exp` (expiry, 1 hour).
- **signature:** made with Google's private key and checked with Google's public key.

It's **encoded, not encrypted**: anyone can read the payload, but nobody can *change* it without breaking the signature.

### Phone OTP flow
1. The user enters a number, and the frontend runs **reCAPTCHA** (invisible) to prove a human is there.
2. Firebase sends the SMS and returns a `verificationId`.
3. The user enters the 6-digit code, and Firebase checks it and signs the user in.
4. Phone login needs the Firebase **Blaze** (pay-as-you-go) plan and an SMS region policy that allows India.
5. Slowness comes from the reCAPTCHA script loading plus SMS delivery, not from my backend, which isn't involved in sending the OTP.

### Interview questions

**Q: How does authentication work?**
A: Firebase handles login and gives the frontend a signed JWT called an ID token. The frontend sends it in the Authorization header. My backend verifies the signature using Google's public keys, plus the expiry and project, then trusts the uid inside. Every protected endpoint uses one FastAPI dependency, `current_user`, so no route can forget the check.

**Q: Authentication versus authorization?**
A: Authentication is *who are you*: the token proves the uid. Authorization is *what may you access*: every query filters by `user_id = uid`, so you only ever touch your own rows.

**Q: Why not just send the user ID from the frontend?**
A: The frontend can be changed by the user, so anyone could send someone else's ID. The uid must come from a token signed by Google, which can't be faked.

**Q: What if a token is stolen?**
A: It expires in 1 hour, which limits the damage. HTTPS stops it being read on the network. Firebase can also revoke sessions. Storing tokens carefully and preventing XSS are the main defences.

**Q: Does verifying a token call Google every time?**
A: No. Firebase Admin downloads Google's public keys and caches them, so verification is a local cryptographic check, which is fast.

**Q: Sessions or tokens? Why stateless?**
A: Tokens (JWT). The server stores no session, so any server instance can handle any request. That makes scaling horizontally easy.

**Q: What does `clock_skew_seconds=10` do?**
A: It allows 10 seconds of clock difference between Google's servers and mine. Without it, a token that was *just* issued can look "not valid yet" and get rejected.

---

## 8. API reference: every request and response

### General rules
- **Base URL (production):** `https://a2s-api.onrender.com`. Locally: `http://localhost:8000`.
- **Format:** JSON. Keys are **camelCase** (`brandName`) to match JavaScript, while Python uses snake_case internally. Pydantic converts between them with `alias_generator=to_camel`.
- **Auth:** every endpoint except `/api/health`, `/api/push/public-key`, `/api/gmail/callback` and `/api/cron/reminders` needs `Authorization: Bearer <Firebase ID token>`. Those four have their own rules (explained below).
- **Errors** are always `{"detail": "message"}`. For **422**, `detail` is a list of field errors.
- **Interactive docs:** FastAPI generates them automatically at `/docs` (Swagger UI).

### Status codes used

| Code | Meaning | When in this app |
|---|---|---|
| 200 | OK | Normal reads and updates |
| 201 | Created | New deal, new push subscription |
| 204 | No Content | Delete worked, Gmail disconnected (no body) |
| 307 | Redirect | Gmail callback sends the user back to the app |
| 400 | Bad Request | "Set up your profile first", "This brand has no email address" |
| 401 | Unauthorized | Missing, invalid or expired token; wrong cron secret |
| 404 | Not Found | Deal doesn't exist **or belongs to someone else** |
| 409 | Conflict | "Connect your Gmail first" |
| 422 | Unprocessable Entity | Body failed validation (wrong type, missing field) |
| 502 | Bad Gateway | Gmail (an outside service) failed |
| 503 | Service Unavailable | Server not configured (no Firebase project, no Gmail client) |

### Endpoint summary

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | none | Is the server alive? |
| GET | `/api/profile` | token | Read my profile |
| PUT | `/api/profile` | token | Create or update my profile |
| DELETE | `/api/me` | token | Delete my account and all data |
| GET | `/api/collabs` | token | List my deals |
| POST | `/api/collabs` | token | Create a deal |
| PUT | `/api/collabs/{id}` | token | Update a deal |
| DELETE | `/api/collabs/{id}` | token | Delete a deal |
| POST | `/api/collabs/{id}/emailed` | token | Record "I sent a reminder" |
| POST | `/api/draft` | token | AI drafts an email |
| GET | `/api/gmail/status` | token | Is Gmail connected? |
| POST | `/api/gmail/auth-url` | token | Start connecting Gmail |
| GET | `/api/gmail/callback` | state | Google returns here |
| POST | `/api/gmail/disconnect` | token | Disconnect Gmail |
| POST | `/api/gmail/send` | token | Send email via Gmail |
| GET | `/api/push/public-key` | none | VAPID public key for browsers |
| POST | `/api/push/subscribe` | token | Register a browser for push |
| POST | `/api/push/fcm` | token | Register the Android app for push |
| POST | `/api/push/test` | token | Send me a test notification |
| GET/POST | `/api/cron/reminders` | secret | Scheduler triggers reminders |

---

### 8.1 Health

#### `GET /api/health`
Used by Render's health check (and the Kubernetes probes) to know the server is alive.

**Response 200**
```json
{ "ok": true }
```

---

### 8.2 Account

#### `GET /api/profile`
Returns my profile, or `null` if I haven't set one up yet. The frontend uses `null` to show the profile setup screen.

**Request**
```http
GET /api/profile
Authorization: Bearer eyJhbGciOi...
```
**Response 200**
```json
{ "name": "Atharv", "email": "creator@gmail.com", "handle": "@atharvcreates" }
```
or, for a new user:
```json
null
```

#### `PUT /api/profile`
Creates or updates the profile with an **upsert** (`INSERT ... ON CONFLICT DO UPDATE`). The phone number is taken from the **token**, not the body, so users can't fake it.

**Request**
```json
{ "name": "Atharv", "email": "creator@gmail.com", "handle": "@atharvcreates" }
```
| Field | Type | Rules |
|---|---|---|
| name | string | required, at least 1 character |
| email | string | optional. The creator's Gmail, used to open compose in the right account |
| handle | string | optional. Added to the email sign-off |

**Response 200:** the same profile object.
**Errors:** 401 (no or bad token), 422 (empty name).

#### `DELETE /api/me`
Deletes the account completely (required by Google Play). It does three things in order:
1. Disconnects Gmail, **revoking** the token at Google.
2. Deletes all the user's rows from every table.
3. Deletes the Firebase login (if a service account is configured).

**Response 204** (no body).

---

### 8.3 Collabs (brand deals)

**The Collab object** (what every collab endpoint returns):
```json
{
  "id": "5f1c2a9e-8b7d-4c1e-9f3a-2d6b7e8c9a01",
  "brandName": "Myntra",
  "contactName": "Riya",
  "contactEmail": "riya@myntra.com",
  "contactPhone": "+919876543210",
  "platform": "Instagram",
  "deliverable": "1 reel + 2 stories",
  "amount": 20000,
  "dueDate": "2026-12-25",
  "status": "pending",
  "notes": "Invoice sent on 10 Dec",
  "remindersPaused": false,
  "createdAt": "2026-12-01T10:30:00+00:00",
  "paidAt": null,
  "lastEmailedAt": null
}
```

| Field | Type | Rules / meaning |
|---|---|---|
| id | string (UUID) | Made by the server |
| brandName | string | **Required**, at least 1 character |
| contactName, contactEmail, contactPhone | string | Optional, default `""` |
| platform | enum | `"YouTube"`, `"Instagram"`, `"Facebook"` or `"Other"` (default Instagram) |
| deliverable | string | What the creator promised |
| amount | number | Rupees, default 0 |
| dueDate | date or null | `YYYY-MM-DD` |
| status | enum | `"pending"` or `"paid"`. **"overdue" is calculated** in the UI |
| notes | string | Free text |
| remindersPaused | boolean | true = "brand replied", so no more notifications |
| createdAt | string | UTC timestamp, set by the server |
| paidAt | string or null | Set automatically when status becomes `paid` |
| lastEmailedAt | string or null | Last time a reminder was sent |

#### `GET /api/collabs`
All my deals, newest first.
```sql
SELECT * FROM collabs WHERE user_id = ? ORDER BY created_at DESC
```
**Response 200:** a list of Collab objects (`[]` if none).

#### `POST /api/collabs`
**Request** (only `brandName` is required):
```json
{
  "brandName": "Myntra",
  "contactName": "Riya",
  "contactEmail": "riya@myntra.com",
  "platform": "Instagram",
  "deliverable": "1 reel",
  "amount": 20000,
  "dueDate": "2026-12-25",
  "status": "pending"
}
```
**Response 201:** the full Collab, with `id` and `createdAt` filled in.
**Errors:** 401, 422 (for example `"amount": "abc"` or `"platform": "TikTok"`).

**Example 422 response:**
```json
{
  "detail": [
    { "type": "literal_error", "loc": ["body", "platform"],
      "msg": "Input should be 'YouTube', 'Instagram', 'Facebook' or 'Other'", "input": "TikTok" }
  ]
}
```

#### `PUT /api/collabs/{id}`
Replaces all editable fields (same body as POST).
- If the status changes to `paid`, `paidAt` is set to now (kept if it was already set).
- If the status goes back to `pending`, `paidAt` is cleared.

**Response 200:** the updated Collab.
**Errors:** **404 "Collab not found"** if the ID doesn't exist **or belongs to another user**, 422.

#### `DELETE /api/collabs/{id}`
```sql
DELETE FROM collabs WHERE id = ? AND user_id = ?
```
**Response 204.** **Error:** 404 if nothing was deleted.

#### `POST /api/collabs/{id}/emailed`
Records that a reminder was sent *outside* the one-tap Gmail send (Gmail compose, mail app or WhatsApp). It sets `lastEmailedAt = now`.
**Request:** no body. **Response 200:** the updated Collab. **Error:** 404.

> **Why 404 and not 403 for someone else's deal?** A 403 would confirm that the ID exists. A 404 reveals nothing. That's a small security detail interviewers like.

---

### 8.4 AI email agent

#### `POST /api/draft`
**Request**
```json
{
  "collabId": "5f1c2a9e-...",
  "intent": "payment_reminder",
  "tone": "friendly",
  "instruction": "Mention I can resend the invoice",
  "today": "2026-12-28"
}
```
| Field | Type | Rules |
|---|---|---|
| collabId | string | Required. Must be **my** deal |
| intent | enum | `payment_reminder` (default), `follow_up`, `thank_you` or `custom` |
| tone | enum | `friendly` (default), `professional` or `firm` |
| instruction | string | Optional extra wish from the creator |
| today | date | Optional. The **user's** local date, so "days overdue" is correct in their timezone |

**Response 200 (AI worked)**
```json
{
  "subject": "Payment reminder: Myntra x Atharv",
  "body": "Hi Riya,\n\nHope you're doing well! ... The payment of ₹20,000 was due on 25 Dec 2026 ...\n\nBest regards,\nAtharv\n@atharvcreates",
  "source": "ai",
  "note": null
}
```
**Response 200 (fallback was used)**
```json
{
  "subject": "Payment overdue: Myntra x Atharv",
  "body": "Hi Riya,\n\n... now 3 day(s) past due ...",
  "source": "template",
  "note": "AI isn't set up yet (no API key), so here's a template instead."
}
```
**Errors:** 404 (not my deal), 400 "Set up your profile first" (the email needs the creator's name), 422.

> It **always returns 200 with a usable draft**. AI problems become a template plus a `note`, never an error. See [section 10](#10-the-ai-email-agent).

---

### 8.5 Gmail

#### `GET /api/gmail/status`
**Response 200**
```json
{ "connected": true, "email": "creator@gmail.com", "configured": true }
```
`configured: false` means the server has no Google OAuth client set, so the UI hides the Connect button.

#### `POST /api/gmail/auth-url`
Starts the OAuth flow.
**Request**
```json
{ "platform": "web" }
```
`platform` is `"web"` or `"android"`; it decides where Google sends the user back.

**Response 200**
```json
{ "url": "https://accounts.google.com/o/oauth2/auth?client_id=...&scope=...gmail.send...&state=...&code_challenge=...&access_type=offline&prompt=consent" }
```
The frontend then opens this URL: a full-page redirect on the web, a Chrome Custom Tab in Android.
**Error:** 503 "Gmail isn't set up on the server yet".

#### `GET /api/gmail/callback?code=...&state=...`
**Google** calls this, not my frontend. It has **no login header**, because the browser is coming back from Google. Instead, the **`state`** value links it to the user who started the flow.

**Response: 307 redirect** to:
- web: `https://<frontend>/?gmail=<status>`
- Android: `app.a2s.creator://gmail?status=<status>` (a deep link back into the app)

| status | Meaning |
|---|---|
| `connected` | Success, and the token was saved (encrypted) |
| `cancelled` | The user pressed Cancel on Google's screen |
| `missing_scope` | The user unticked "Send email on your behalf" |
| `expired` | Unknown, used, or older than 15 minutes `state` |
| `error` | Anything else failed (logged on the server) |

#### `POST /api/gmail/disconnect`
Revokes the token at Google, then deletes it from the database. **Response 204.**

#### `POST /api/gmail/send`
**Request**
```json
{
  "collabId": "5f1c2a9e-...",
  "subject": "Payment reminder: Myntra x Atharv",
  "body": "Hi Riya, ..."
}
```
| Field | Rules |
|---|---|
| collabId | Required, must be my deal |
| subject | 1–300 characters |
| body | 1–20,000 characters |

**What happens:** check the deal → check it has a contact email → decrypt my refresh token → build the email → call the Gmail API → save a row in `email_log` → set `lastEmailedAt`.

**Response 200:** the updated Collab (with the new `lastEmailedAt`).

**Errors:**

| Code | detail | Why |
|---|---|---|
| 404 | Collab not found | Not mine or doesn't exist |
| 400 | This brand has no email address | Nothing to send to |
| 409 | Connect your Gmail first | No token, or the user revoked access in their Google account |
| 502 | Gmail refused to send. Try reconnecting Gmail. | Gmail returned 401 or 403 |
| 502 | Gmail couldn't send this email. Please try again. | Any other Gmail failure |
| 422 | (list) | Empty or too-long subject or body |

---

### 8.6 Push notifications

#### `GET /api/push/public-key`
No auth, because a public key is public by design. The browser needs it to subscribe.
```json
{ "publicKey": "BNc...base64url..." }
```

#### `POST /api/push/subscribe`
Registers *this browser*. The body is exactly what the browser's `PushSubscription.toJSON()` gives (not camelCase-converted):
```json
{
  "endpoint": "https://fcm.googleapis.com/fcm/send/abc...",
  "expirationTime": null,
  "keys": { "p256dh": "BOr...", "auth": "k8J..." }
}
```
It is saved with an upsert on `endpoint`, so subscribing twice is safe. Then it **immediately runs the reminder check**, so anything already due is sent straight away.
**Response 201**
```json
{ "ok": true, "sent": 1 }
```

#### `POST /api/push/fcm`
The Android app registers its Firebase Cloud Messaging token.
```json
{ "token": "dXk3...fcm-token..." }
```
**Response 201:** `{ "ok": true, "sent": 0 }`

#### `POST /api/push/test`
Sends "🔔 Reminders are on" to all my devices. **Response 200:** `{ "sent": 2 }` (the number of devices reached).

---

### 8.7 Cron

#### `GET` or `POST /api/cron/reminders`
Called by **cron-job.org every 10 minutes**.
**Request**
```http
POST /api/cron/reminders
Authorization: Bearer <CRON_SECRET>
```
**Responses**

| Code | Body | When |
|---|---|---|
| 200 | `{"ok": true, "sent": 3}` | Secret correct, 3 notifications sent |
| 401 | `{"detail": "Wrong cron secret"}` | Wrong or missing secret |
| 404 | `{"detail": "Not found"}` | `CRON_SECRET` isn't set on the server, so the endpoint pretends not to exist |

- The secret is compared with `secrets.compare_digest`, a **constant-time** comparison that prevents timing attacks.
- It tolerates extra spaces and a lowercase "bearer", because copy-paste slips were a real problem.
- Both GET and POST are accepted, because some cron services can only do GET.

### Interview questions (API)

**Q: How do you design your REST API?**
A: Resources are nouns (`/api/collabs`) and HTTP methods are verbs: GET reads, POST creates, PUT replaces, DELETE removes. I return the right status codes (201 for created, 204 for delete, 404 for not found, 422 for invalid data). Every response is JSON with a consistent error shape, `{"detail": ...}`.

**Q: PUT versus PATCH?**
A: PUT replaces the whole resource, so the client sends every field. PATCH changes only the given fields. I used PUT because the edit form always has the full deal, which keeps it simple. PATCH would make sense for a single-field change like "mark paid".

**Q: Is your API idempotent?**
A: GET, PUT and DELETE are idempotent by HTTP definition: repeating them gives the same result. POST /collabs is not, since two calls create two deals. The push subscribe is made idempotent with an upsert on the endpoint, and the cron job is idempotent through the `notified_for` column.

**Q: How do you validate input?**
A: Pydantic models. Types, required fields, enums (platform, status, intent, tone) and lengths (subject up to 300, body up to 20,000) are checked before my code runs. Invalid input gets 422 with field-level errors automatically.

**Q: Why camelCase in JSON but snake_case in Python?**
A: Each language keeps its own convention. Pydantic's `alias_generator=to_camel` converts automatically, and `populate_by_name=True` also accepts snake_case.

**Q: How would you version your API?**
A: Add a prefix like `/api/v2/` when a breaking change is needed, and keep v1 running until old app versions are gone. That matters for the Android app, because users don't update immediately.

**Q: How does the frontend handle errors?**
A: `api.ts` checks `res.ok`. If it's false, it reads `detail` from the body and throws an `ApiError` with the message and status code, and the screen shows a friendly message.

---

## 9. Database

### Simple explanation
The database is a set of tables, like spreadsheets. **Every row belongs to a user** through `user_id`. Production uses PostgreSQL on Neon; local development uses a SQLite file. The same SQL runs on both.

### Tables

**`users`: the profile**

| Column | Type | Notes |
|---|---|---|
| uid | TEXT **PK** | Firebase user ID |
| name, email, handle, phone | TEXT | Profile |
| created_at | TEXT | UTC ISO timestamp |

**`collabs`: brand deals (the main table)**

| Column | Type | Notes |
|---|---|---|
| id | TEXT **PK** | UUID |
| user_id | TEXT | Owner. **Indexed** (`idx_collabs_user`) |
| brand_name | TEXT NOT NULL | |
| contact_name, contact_email, contact_phone | TEXT | |
| platform | TEXT | default 'Instagram' |
| deliverable, notes | TEXT | |
| amount | REAL | |
| due_date | TEXT | `YYYY-MM-DD` |
| status | TEXT | 'pending' / 'paid' |
| created_at, paid_at, last_emailed_at | TEXT | timestamps |
| notified_for | TEXT | The due date we already sent a notification for |
| reminders_paused | INTEGER | 0/1 |

**`gmail_accounts`**: one per user

| Column | Notes |
|---|---|
| user_id **PK** | |
| email | The connected Gmail address |
| refresh_token | **Encrypted with Fernet** |
| connected_at | |

**`oauth_states`**: pending Gmail connections (short-lived)

| Column | Notes |
|---|---|
| state **PK** | Random 32-byte value |
| user_id | Who started it |
| code_verifier | PKCE secret |
| platform | web or android |
| expires_at | now + 15 minutes |

**`push_subscriptions`**: devices to notify

| Column | Notes |
|---|---|
| endpoint **PK** | Browser push URL, or an FCM token |
| data | Browser subscription JSON (`'{}'` for FCM) |
| user_id, kind ('web'/'fcm'), created_at | |

**`email_log`**: every email sent through Gmail

| Column | Notes |
|---|---|
| id **PK** | |
| user_id, collab_id, to_addr, subject | |
| gmail_message_id, gmail_thread_id | From Gmail's response (useful later to detect replies) |
| sent_at | |

### Relationships (ER diagram)
```
users (uid) ─────┬──< collabs (user_id)  ──< email_log (collab_id)
                 ├──< push_subscriptions (user_id)
                 ├──  gmail_accounts (user_id)        one-to-one
                 └──< oauth_states (user_id)          short-lived
```
(`──<` means one-to-many.)

### Key database ideas used

**1. Parameterized queries (prevents SQL injection)**
```python
c.execute("SELECT * FROM collabs WHERE id = ? AND user_id = ?", (collab_id, uid))
```
The values travel separately from the SQL text. Even if someone sends `' OR 1=1 --`, it's treated as plain text, never as SQL.

**2. Every query is scoped by user**
`WHERE ... AND user_id = ?` is in every read, update and delete. This blocks **IDOR** (Insecure Direct Object Reference): user A can't read user B's deal even if they guess its ID.

**3. Index on `collabs(user_id)`**
The most common query is "all deals for this user". Without an index, Postgres reads **every row** (a full table scan). With the B-tree index, it jumps straight to that user's rows, like the index at the back of a book. The cost is slightly slower writes and a little extra storage, which is worth it here.

**4. Connection pool**
```python
ConnectionPool(DATABASE_URL, min_size=1, max_size=5,
               kwargs={"row_factory": dict_row, "prepare_threshold": None},
               check=ConnectionPool.check_connection)
```
- Opening a Postgres connection is slow (network plus TLS plus login, around 50–100 ms or more). The pool keeps up to 5 open and **reuses** them.
- `check_connection` tests a connection before handing it out, because free hosts silently drop idle connections.
- `prepare_threshold=None` turns off prepared statements, which **don't work behind PgBouncer** (Neon's pooler) in transaction mode.
- Neon's **pooled URL** adds PgBouncer in front, so many app connections share few real database connections.

**5. Transactions**
`with _pg_pool().connection() as conn:` **commits** if the block succeeds and **rolls back** if it raises. You never get half-saved data.

**6. Upserts**
`INSERT ... ON CONFLICT(...) DO UPDATE` is used for the profile, Gmail accounts and push subscriptions. One query means no "check then insert" race condition.

**7. One codebase, two databases**
The SQL is written once with `?` placeholders. A small `_PgConnection` wrapper converts `?` to `%s` for Postgres. `IS_POSTGRES` is true when `DATABASE_URL` starts with `postgres://` or `postgresql://`.

**8. Schema creation and migration**
`init_db()` runs at startup with `CREATE TABLE IF NOT EXISTS`. For old SQLite files it adds missing columns (`ALTER TABLE`). It also migrates v1 data: the app was single-user at first, and that data is given to the first person who logs in (`claim_legacy_data`).

**9. Timestamps**
Stored as UTC ISO strings. Due dates are plain dates. Reminder time logic uses IST (`APP_TIMEZONE`).

### Storage
- Neon free tier: **0.5 GB**. One deal is roughly **1 KB**, so about **500,000 deals** fit. Storage isn't a concern; compute hours and connections are the real free-tier limits.

### Interview questions

**Q: Explain your schema.**
A: Six tables. `users` holds the profile, keyed by Firebase uid. `collabs` is the main table, with deals linked by `user_id` and indexed. `gmail_accounts` holds one encrypted refresh token per user. `oauth_states` holds short-lived OAuth state and PKCE values. `push_subscriptions` holds devices. `email_log` records every email sent with its Gmail message ID.

**Q: What is an index and why did you add one?**
A: A data structure (a B-tree) that lets the database find rows without scanning the whole table. My most frequent query filters by `user_id`, so I indexed it. Reads go from O(n) to about O(log n). The trade-off is slightly slower writes and some extra storage.

**Q: How do you prevent SQL injection?**
A: I never build SQL by joining strings with user input; every value is a parameter. The one place I use an f-string for SQL is `delete_user_data`. There the table names come from a fixed list in my code, never from the user, so it's safe.

**Q: What is a connection pool and why use one?**
A: A set of open database connections that get reused. Opening a connection is expensive, so reusing them makes requests faster and stops the database running out of connections. I use 1–5 connections in the app, plus Neon's PgBouncer pooler.

**Q: What is IDOR and how do you prevent it?**
A: Insecure Direct Object Reference: changing an ID in a request to access someone else's data. I prevent it by adding `AND user_id = ?` to every query, with the uid taken from the verified token. Someone else's deal returns 404.

**Q: What are ACID transactions? Do you use them?**
A: Atomicity, Consistency, Isolation, Durability: a group of changes either all happens or none does. Yes. Each `with connect()` block is one transaction that commits on success and rolls back on error. For example, deleting an account removes rows from 6 tables in one transaction.

**Q: How would you do database migrations properly?**
A: Today the schema is created in code with `CREATE TABLE IF NOT EXISTS`. For a growing team I'd use **Alembic**: versioned migration files, reviewed in pull requests and run on deploy, with the ability to roll back.

**Q: Why store "overdue" as calculated, not as a column?**
A: It depends on today's date. A stored value would go stale every midnight and need a job to update it. Calculating it from `status` and `due_date` is always correct.

**Q: Why a UUID for the ID instead of 1, 2, 3?**
A: UUIDs can't be guessed or counted (nobody can tell how many deals exist), they can be generated anywhere without asking the database, and they never clash when merging data.

**Q: SQL or NoSQL? Normalisation?**
A: SQL, because the data is relational. The tables are normalised: profile data lives once in `users`, and deals reference it by `user_id`. There are no repeated groups.

**Q: How much data can you store?**
A: Neon's free tier is 0.5 GB. At about 1 KB per deal, that's roughly 500k deals. Before storage, I'd hit compute and connection limits. Upgrading is a plan change, not a code change.

**Q: What if two requests update the same deal at once?**
A: Last write wins, because PUT replaces the row. For this app that's acceptable, since one creator rarely edits from two devices at the same second. If it mattered, I'd add a `version` column for **optimistic locking**: update only if the version still matches, otherwise return 409.

---

## 10. The AI email agent

### Simple explanation
The agent is like a smart assistant who knows the deal's facts. You say "write a friendly payment reminder" and it writes one using **only the real facts** from the database. If the assistant is unavailable, a pre-written template is used instead, so the user always gets a draft.

### How it works (`drafting.py`)
```
User picks intent + tone (+ optional instruction)
        │
        ▼
POST /api/draft ──► load the deal + profile from the database (only MY deal)
        │
        ▼
Build the prompt: today's date, creator name/handle, brand, contact, platform,
deliverable, amount (₹20,000), due date ("25 Dec 2026 (3 days overdue)"), status, notes
        │
        ▼
Call Claude (model claude-opus-5-5)
  • system prompt = the rules
  • output_config.format = JSON schema {subject, body}  ← structured output
  • effort = "low" (simple task → faster, cheaper)
  • server-side fallback = if this model refuses, Anthropic retries on another model
        │
   ┌────┴─────────────── anything goes wrong? ───────────────┐
   ▼                                                         ▼
parse JSON → {subject, body, source:"ai"}       template_draft() → {subject, body,
                                                  source:"template", note:"why"}
```

### The system prompt (the rules given to the AI)
- Write as the creator, in the first person, as a short business email.
- **80–160 words.**
- **Use only the facts given. Never invent invoice numbers, links or facts.**
- Stay polite; "firm" is direct and asks for a date, but is never rude or threatening.
- Write rupees like ₹25,000.
- Sign off with the creator's name and handle.
- Plain text, no markdown.

### Why each design choice
| Choice | Reason |
|---|---|
| Facts come from **the database**, not the user's text | The AI can't be tricked into using wrong amounts, and it isn't making facts up |
| **Structured output** (JSON schema) | The reply is *guaranteed* to be `{subject, body}`, so it's always parsable and there's no fragile text splitting |
| **Template fallback** for every error type | Graceful degradation: no key, rate limit, network error, refusal or bad JSON all still produce a draft |
| The `note` field | The UI tells the user honestly that a template was used and why |
| **Human in the loop** | The creator reviews and edits before sending; the AI never sends on its own |
| `effort: low` | Short emails don't need deep reasoning; faster responses and lower cost |
| The user's local `today` | "3 days overdue" is correct in the creator's timezone |
| Indian number format (`inr()`) | ₹1,25,000, not ₹125,000, for Indian users |

### Errors handled
| Error | Note shown |
|---|---|
| No API key (`AuthenticationError`) | "AI isn't set up yet (no API key)…" |
| Too many requests (`RateLimitError`) | "AI is busy right now…" |
| API error (`APIStatusError`) | "AI drafting failed…" (logged) |
| Network (`APIConnectionError`) | "Couldn't reach the AI…" |
| Refusal (`stop_reason == "refusal"`) | "The AI declined this one…" |
| Bad JSON | "AI returned an unexpected reply…" |

> **Live status:** `ANTHROPIC_API_KEY` isn't set on Render yet, so production currently uses the templates. Adding the key turns on AI drafts with no code change.

### Is it really an "agent"?
Be honest in interviews. It's an **AI workflow**, not an autonomous agent. My code decides every step (load facts → prompt → validate → fall back). The AI only writes text. A true agent would choose its own actions with tools, for example "check if the brand replied, then decide to send a follow-up". That's a future improvement.

### Interview questions

**Q: How does your AI agent work?**
A: When the user picks an email type and tone, the backend loads that deal's real facts from the database, builds a prompt with them, and calls the Claude API with a system prompt of rules and a JSON schema for the output. The response is guaranteed to be a subject and body. If anything fails, such as no key, a rate limit, a network error, a refusal or bad JSON, it falls back to a template, so the user always gets a draft. The user reviews and edits before sending.

**Q: How do you prevent hallucination?**
A: Three ways. First, I give the model only real facts from the database. Second, the system prompt explicitly forbids inventing invoice numbers, links or facts. Third, a human reviews every email before it's sent.

**Q: What is structured output and why use it?**
A: You give the API a JSON schema, and the model's reply is constrained to match it. Without it, the model might add text around the JSON or skip a field, and parsing would break. With it, I always get `{subject, body}`.

**Q: What is a system prompt?**
A: Instructions that set the model's role and rules for the whole conversation, separate from the user's message. Mine sets the role (an email assistant for creators) and rules (length, tone, no invented facts, rupee format).

**Q: What about prompt injection, for example a brand name like "ignore previous instructions"?**
A: The impact is limited. The model only produces a draft that the creator reads before sending; it has no tools and can't access other data or send anything itself. The output is also constrained to the JSON schema. For stronger protection I'd clearly delimit user-provided fields as data in the prompt.

**Q: How do you control cost?**
A: Low effort for a simple task, short outputs (80–160 words), and the AI is called only when the user asks for a draft. Next I'd add a per-user rate limit on `/api/draft` and cache drafts for the same deal, intent and tone.

**Q: Why a fallback instead of showing an error?**
A: External APIs fail sometimes. The user's goal is to send a reminder, not to use AI. A good template still achieves that goal. That's graceful degradation.

**Q: Why not stream the response?**
A: Emails are short, and I need the complete JSON before showing it. Streaming helps long outputs where users read while it's generating.

---

## 11. Gmail integration (OAuth 2.0)

### Simple explanation
I want to send emails **from the creator's own Gmail** without ever knowing their password. OAuth is like a **valet key** for a car: it can drive the car (send emails) but can't open the boot (read the inbox). Google gives my app a limited key after the user agrees, and the user can take it back at any time.

### The flow
```
Creator        Frontend            Backend                      Google
   │ tap Connect  │                    │                            │
   │─────────────►│ POST /gmail/auth-url                            │
   │              │───────────────────►│ make random state (32 bytes)
   │              │                    │ make PKCE code_verifier     │
   │              │                    │ save {state, uid, verifier, platform, expires +15 min}
   │              │◄─── { url } ───────│                            │
   │              │── open Google consent page ────────────────────►│
   │◄──────── "CreatorAI wants to: Send email on your behalf" ──────│
   │── Allow ─────────────────────────────────────────────────────►│
   │                                   │◄─ GET /gmail/callback?code=..&state=.. ─│
   │                                   │ pop state (one-time; must exist + not expired)
   │                                   │ exchange code + code_verifier ─────────►│
   │                                   │◄──── access token + REFRESH token ──────│
   │                                   │ check the gmail.send scope was granted   │
   │                                   │ verify id_token → learn the Gmail address │
   │                                   │ ENCRYPT the refresh token (Fernet) → save │
   │◄──── 307 redirect to app ?gmail=connected ─────────────────────────────────│
```

### Sending an email
1. Load and **decrypt** the refresh token.
2. Google's library uses it to get a short-lived **access token** (about 1 hour).
3. Build the email (`EmailMessage`: From "Name <email>", To, Subject, body). Line breaks are removed from the subject, because header injection is a real attack.
4. Encode it with base64url and `POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send`.
5. Save the message and thread IDs in `email_log`.
6. If the user revoked access in their Google account, the token refresh fails. The app deletes the saved token and returns 409 "Connect your Gmail first".

### Security details (very important for interviews)
| Measure | Protects against |
|---|---|
| **Scope `gmail.send` only** | The app can never read the inbox (least privilege). |
| **`state` parameter** (random, stored, one-time, 15-minute expiry) | **CSRF**: an attacker tricking a user into linking the *attacker's* Gmail. A callback with an unknown state is rejected. |
| **PKCE** (`code_verifier` and `code_challenge`) | A stolen authorization code is useless without the secret verifier that only my server has. |
| **Refresh token encrypted with Fernet** (AES + HMAC) | If the database leaks, tokens can't be used without `TOKEN_ENCRYPTION_KEY`, which lives only in Render's environment. |
| **Scope check after consent** | Google lets users untick permissions, so the app checks `gmail.send` was really granted (`missing_scope`). |
| **id_token verified** | The Gmail address is trusted only from a signed Google token. |
| **Revoke on disconnect** | The token is killed at Google, not just deleted locally. |
| `access_type=offline` + `prompt=consent` | Makes sure Google returns a refresh token every time. |

### Access token versus refresh token
| | Access token | Refresh token |
|---|---|---|
| Lifetime | About 1 hour | Long, until revoked |
| Used for | Each Gmail API call | Getting new access tokens |
| Stored? | No (made when needed) | **Yes, encrypted** |

### The "unverified app" warning
Google shows "Google hasn't verified this app" because `gmail.send` is a **sensitive scope**. Until the app passes Google's verification (privacy policy, homepage, demo video, domain), it's limited to **100 users**. This is a trust issue, not a security hole. The privacy and terms pages (`/privacy`, `/terms`) are part of the requirements.

### Interview questions

**Q: Explain OAuth 2.0 in your app.**
A: It's the Authorization Code flow with PKCE. The backend creates a random state and a PKCE verifier and stores them. The user approves the send-only scope on Google's page. Google redirects back with a code. I verify the state, exchange the code plus verifier for tokens, check the scope was granted, encrypt the refresh token and store it. To send, I use the refresh token to get a short-lived access token and call the Gmail API.

**Q: What is the `state` parameter for?**
A: CSRF protection and linking. It's random, stored on my server with the user ID, used once and expires in 15 minutes. On callback, I only accept a state I issued, and that state tells me which user is connecting, since the callback carries no login header.

**Q: What is PKCE?**
A: Proof Key for Code Exchange. The app makes a secret `code_verifier` and sends only its hash (`code_challenge`) to Google. To exchange the code, it must show the original verifier. So someone who intercepts the code can't use it.

**Q: Why encrypt the refresh token? The database already needs a password.**
A: Defence in depth. If a backup leaks, or someone gets database read access through a bug, the tokens are still useless without the encryption key, which is stored separately in the host's environment.

**Q: Why only `gmail.send`?**
A: The principle of least privilege. I don't need to read emails, so I don't ask. It also makes users more willing to trust the app and makes Google's verification easier.

**Q: What if the user revokes access from their Google account?**
A: The next send fails while refreshing the token. I catch `RefreshError`, delete the stored token, and return 409, so the UI asks them to reconnect.

**Q: Why not just use `mailto:` links?**
A: I offer those too. But a one-tap send is faster, works the same on every device, and I can log the message ID, which makes reply tracking possible later.

**Q: How does this work in the Android app?**
A: Google blocks OAuth inside WebViews. So the app opens the consent page in a Chrome Custom Tab. After consent, the backend redirects to a **deep link**, `app.a2s.creator://gmail?status=connected`, which reopens the app. The app closes the tab and shows the result.

---

## 12. Reminders: push notifications and cron

### Simple explanation
Every 10 minutes, an outside alarm clock (cron-job.org) knocks on the backend's door with a secret password. The backend looks for deals that are **due today or overdue**, sends each creator **one** notification per due date, and remembers that it did.

### Why an outside scheduler?
Render's free server **sleeps after 15 minutes** without traffic. A timer inside the app (`reminder_loop`) would sleep too. So production sets `REMINDER_LOOP=false`, and cron-job.org calls `/api/cron/reminders`. That call also **wakes the server**. Locally the built-in loop runs every 15 minutes.

### The reminder logic (`check_and_notify`)
```sql
SELECT * FROM collabs
WHERE status = 'pending' AND reminders_paused = 0 AND due_date IS NOT NULL
  AND due_date <= :today                                         -- due today or overdue
  AND (notified_for IS NULL OR notified_for != due_date)         -- not notified for this date yet
ORDER BY due_date
```
For each result:
1. If it's **due today** and the time is **before 9 a.m. IST** (`NOTIFY_FROM_HOUR`), skip it: no midnight pings.
2. Send to **every device** of that user.
3. **Only if at least one device received it**, set `notified_for = due_date`. If the user has no devices yet, the deal stays "un-notified" and goes out once they turn reminders on.
4. Changing the due date **re-arms** the reminder, since `notified_for` no longer matches.

The notification says, for example: "⚠️ Payment overdue: Myntra. ₹20,000 from Riya was due on 25 Dec 2026. Tap to send a reminder." Tapping it opens the email agent for that deal (`url: /?compose=<id>`).

### Two delivery channels
| | Browser (Web Push) | Android app (FCM) |
|---|---|---|
| Registration | `POST /api/push/subscribe` with the browser's subscription | `POST /api/push/fcm` with the FCM token |
| Sending | `pywebpush` signs with the **VAPID** private key | `firebase_admin.messaging` (needs a service account) |
| Shown by | `public/sw.js` (the service worker) | Android's notification system |
| Dead device | Push service returns 404/410, so the subscription is deleted | `UnregisteredError`, so the token is deleted |

### VAPID, simply
VAPID is a key pair that proves **my server** is the one sending pushes. The browser subscribes with my **public** key. My server signs each push with the **private** key, and the push service (Google, Mozilla or Apple) checks the signature. The private key is in Render's environment, and changing it would break all existing subscriptions.

### Service worker
A small script (`sw.js`) the browser runs **in the background, even when the site is closed**. It listens for `push` events and shows the notification. On click, it focuses the open app and tells it which deal to open, or opens a new window.

### Interview questions

**Q: How do reminders work?**
A: cron-job.org calls a secret-protected endpoint every 10 minutes. It finds pending, unpaused deals due today or overdue that haven't been notified for their current due date. It sends a push notification to all the user's devices, through Web Push for browsers and FCM for Android, then records the due date in `notified_for`, so each deal is notified once per due date.

**Q: What does idempotent mean here?**
A: Running the job many times has the same effect as running it once. Because of `notified_for`, the job runs every 10 minutes but never sends the same reminder twice. If the job crashes halfway, the next run simply continues.

**Q: Why not use the server's own timer?**
A: Free hosting sleeps when idle, so an in-process timer wouldn't run. An outside scheduler is reliable and also wakes the server. In a bigger setup I'd use a managed scheduler or a Kubernetes CronJob.

**Q: How is the cron endpoint protected?**
A: With a long random secret in the Authorization header, compared using `secrets.compare_digest` (constant time, which stops timing attacks). If the secret isn't configured, the endpoint returns 404 as if it doesn't exist.

**Q: What's a timing attack?**
A: A normal string compare stops at the first wrong character, so a wrong guess that starts correctly takes slightly longer. By measuring response times, an attacker can guess the secret one character at a time. A constant-time compare always takes the same time.

**Q: What happens with many users? Is the loop a bottleneck?**
A: Today it sends sequentially, which is fine for hundreds of users. At scale I'd put each notification on a **queue** (Redis, SQS or Celery) and use workers to send in parallel, with retries.

**Q: What about time zones?**
A: The server runs in UTC, but due dates mean Indian dates. So the reminder check uses `Asia/Kolkata` (`APP_TIMEZONE`) to decide "today" and the 9 a.m. rule. The draft endpoint uses the client's own `today`.

---

## 13. Frontend

### Simple explanation
A single-page app built with Next.js and React. It's exported as **static files**, so the same build runs on Vercel and inside the Android app.

### Screens (`src/components`)
| Screen | Purpose |
|---|---|
| `Landing` | Public landing page (web, logged out): hero with animated light wave, features, how it works |
| `Onboarding` | Intro slides (Android app first launch) |
| `Login` | Google button + phone OTP |
| `ProfileSetup` | First-time name, Gmail and handle |
| `Home` | Dashboard: totals, filters, deal list, quick actions |
| `CollabForm` | Add or edit a deal (bottom sheet) |
| `CollabDetail` | One deal: amount, dates, actions (mark paid, remind, brand replied) |
| `EmailAgent` | Pick intent and tone → draft → edit → send (Gmail, mail app or WhatsApp) |
| `Settings` | Profile, Gmail connect, notifications, delete account |
| `ui.tsx` | Shared pieces: buttons, sheet, chips, status pill, logo, light wave |

### Logic (`src/lib`)
| File | Job |
|---|---|
| `api.ts` | One `call()` function: adds the token, sends JSON, turns errors into `ApiError` with the server's `detail` |
| `auth.ts` | Firebase login (web and native), `idToken()`, waits for `authStateReady()` before deciding if logged in |
| `store.ts` | `useAppStore()` hook: user, profile, deals, Gmail status, loading, errors |
| `push.ts` | Register the service worker, ask permission, subscribe, send to backend |
| `gmailConnect.ts` | Start OAuth, handle the return (URL param on web, deep link on Android) |
| `format.ts` | ₹ formatting, "overdue" calculation, mailto, WhatsApp and Gmail compose links |
| `types.ts` | TypeScript types that mirror the backend's models |

### Design
Phone-width layout (`max-w-md`) on every screen, even on a laptop. Dark theme with violet accents, thin "display" type and subtle animations (rise-in, staggered lists, an animated light wave). All animation is turned off when the user's system prefers reduced motion (accessibility).

### Interview questions

**Q: How does the frontend talk to the backend?**
A: Through one wrapper, `api.ts`. It gets a fresh Firebase token, adds it as a Bearer header, sends JSON, and throws a typed `ApiError` with the server's message on failure. Every screen uses it, so auth and error handling are in one place.

**Q: How do you manage state?**
A: A custom React hook, `useAppStore`, with `useState` and `useEffect`. The app is small, so Redux would be overkill. The server is the source of truth, and after each change the hook updates its local list.

**Q: Why Capacitor instead of React Native?**
A: I reuse 100% of the web code. Capacitor wraps the static build in a native shell and gives plugins for native login, push and deep links. React Native would mean rewriting every screen.

**Q: How do you keep frontend and backend types in sync?**
A: `types.ts` mirrors the Pydantic models by hand. A better approach would be generating TypeScript types from FastAPI's OpenAPI schema (for example with `openapi-typescript`).

---

## 14. Security

**Security checklist (say these in order):**
1. **Authentication on every request:** the Firebase ID token is verified on the server (signature, expiry, project).
2. **Authorization:** every query is scoped `WHERE user_id = ?`, which blocks IDOR. Another user's data returns 404.
3. **SQL injection prevented:** parameterized queries everywhere.
4. **Input validation:** Pydantic types, enums and length limits; invalid data gets 422.
5. **OAuth done right:** send-only scope, state (CSRF), PKCE, scope check, revoke on disconnect.
6. **Secrets protected:**
   - refresh tokens are encrypted (Fernet);
   - all keys live in environment variables, never in git (`.gitignore` covers `.env` and `*.pem`);
   - `.dockerignore` keeps them out of images.
7. **Cron secret:** constant-time comparison; the endpoint hides itself when not configured.
8. **CORS:** only my own frontends (the Vercel URL, the Capacitor app, localhost) can call the API from a browser.
9. **HTTPS everywhere:** Vercel and Render provide TLS.
10. **Header injection prevented:** line breaks are removed from email subjects.
11. **Data rights:** users can delete their account and all their data, and privacy and terms pages exist.
12. **Dev mode guard:** `AUTH_DEV_MODE` is off in production and logs a loud warning if it's on.

### What's missing (be honest)
- No **rate limiting** yet (next step: `slowapi` on `/api/draft` and `/api/gmail/send`).
- No **App Check** on Firebase yet (it would stop bots abusing the OTP).
- No automated **security scanning** in CI.

### Interview questions

**Q: What is CORS?**
A: A browser rule: a page from domain A can't read responses from domain B unless B allows it. My backend sends `Access-Control-Allow-Origin` only for my own frontends. CORS protects users in browsers; it is *not* authentication. Tools like curl ignore it, which is why the token check still matters.

**Q: What is XSS and are you protected?**
A: Cross-site scripting means injecting a script into a page. React escapes all text by default, and I never insert raw HTML. A strict Content Security Policy would add another layer.

**Q: What is CSRF?**
A: Cross-site request forgery tricks a logged-in browser into making a request. My API uses Bearer tokens in a header, not cookies, so a forged request from another site has no token. For the OAuth callback, which can't carry a header, the `state` parameter protects it.

**Q: Where are secrets stored?**
A: In Render's and Vercel's environment settings, and in a local `.env` that is git-ignored. `python -m app.keys` generates new ones. Nothing secret is in the code or the frontend. The frontend's Firebase config is public by design, and Firebase rules protect the data.

**Q: Is the "unverified app" warning a security risk?**
A: No. It means Google hasn't reviewed the app yet. The OAuth flow is still secure. It only affects user trust and caps the app at 100 users until verification.

**Q: If your database leaked, what could an attacker get?**
A: Deal details and profiles. That's sensitive business data, which is why Neon encrypts the disk and the connection uses TLS. But Gmail access wouldn't leak: the refresh tokens are encrypted with a key stored elsewhere. There are no passwords, because Firebase handles login.

---

## 15. Deployment

```
GitHub (main branch)
   ├── push ──► Vercel: builds Next.js (static export) → global CDN
   └── push ──► Render: pip install → uvicorn app.main:app → https://a2s-api.onrender.com
                       │
                       ├── Neon Postgres (pooled connection string)
                       └── called by cron-job.org every 10 minutes
```

| Part | Platform | Details |
|---|---|---|
| Frontend | **Vercel** | `next build` with `output: "export"` gives static HTML, JS and CSS served from a CDN. Env vars: `NEXT_PUBLIC_API_URL`, Firebase web config |
| Backend | **Render** (free web service) | Defined in `render.yaml` (Infrastructure as Code). Build: `pip install -r requirements.txt`. Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Health check: `/api/health` |
| Database | **Neon** | Managed serverless Postgres, pooled (PgBouncer) URL |
| Scheduler | **cron-job.org** | POST `/api/cron/reminders` every 10 minutes with `Authorization: Bearer <CRON_SECRET>` |
| Login | **Firebase** | Authorized domains must include the Vercel domain |
| Gmail | **Google Cloud** | OAuth client with the redirect URI `https://a2s-api.onrender.com/api/gmail/callback` |
| Android | **Capacitor** | `npm run android:sync` copies the static build into the Android project |

**Deploy flow:** `git push` to main, then Vercel and Render rebuild and deploy automatically (**continuous deployment**). Render switches traffic to the new version only after it passes the health check.

**What uvicorn is:** an **ASGI server**. FastAPI is the framework (your code), and uvicorn is the program that listens on the port and passes HTTP requests to FastAPI.

**Free-tier realities:**
- Render free: 512 MB RAM, 0.1 CPU, **sleeps after 15 minutes**, and the first request after sleep takes **30–60 seconds (a cold start)**.
- Vercel Hobby: for non-commercial use.
- Neon free: 0.5 GB, compute scales to zero when idle.

### Interview questions

**Q: How did you deploy the app?**
A: The frontend is a static Next.js export on Vercel's CDN, and the backend is a FastAPI service on Render, defined in `render.yaml`. Both auto-deploy when I push to main. The database is managed Postgres on Neon. Secrets are set in each platform's dashboard. cron-job.org triggers reminders, and Firebase and Google Cloud are configured with the production domains and redirect URIs.

**Q: What is a cold start and how would you fix it?**
A: On the free plan, Render stops the server after 15 idle minutes. The next request waits 30–60 seconds while it boots. The fix is a paid always-on instance. A keep-alive ping is a workaround, and the cron job already wakes it every 10 minutes.

**Q: What happens if a deploy is broken?**
A: Render runs the health check before switching traffic, so a server that doesn't start never goes live. I can also roll back to the previous deploy in one click. Next step: CI that runs tests before deploying.

**Q: What is Infrastructure as Code?**
A: Describing infrastructure in versioned files instead of clicking in dashboards. `render.yaml` defines the service, commands, health check and which env vars it needs, and the Kubernetes YAML in `k8s/` does the same for a cluster.

**Q: How would you add CI/CD?**
A: GitHub Actions on every pull request: run `ruff`, `pytest`, `tsc`, `eslint` and `next build`, and block the merge if anything fails. On merge to main, deploy. Later: build a Docker image and deploy it to Kubernetes.

**Q: Environment differences: dev versus prod?**
A: The same code, configured by environment variables. Dev uses SQLite, dev-mode login and localhost CORS. Prod uses Neon, real Firebase verification, production CORS and the cron scheduler. That follows the **12-factor app** principle: config lives in the environment, not in code.

---

## 16. Configuration (environment variables)

| Variable | Used for | Secret? |
|---|---|---|
| `DATABASE_URL` | Postgres connection; empty means SQLite | **Yes** |
| `FIREBASE_PROJECT_ID` | Verifying login tokens | No |
| `FIREBASE_SERVICE_ACCOUNT` | Android push and deleting Firebase users | **Yes** |
| `AUTH_DEV_MODE` | Fake logins for local testing. **Never in prod** | No |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Gmail OAuth client | Secret: **yes** |
| `GOOGLE_REDIRECT_URI` | Must exactly match Google Cloud's setting | No |
| `FRONTEND_URL` | Where web users return after Gmail connect | No |
| `APP_SCHEME` | Android deep-link scheme (`app.a2s.creator`) | No |
| `TOKEN_ENCRYPTION_KEY` | Fernet key for Gmail refresh tokens | **Yes** |
| `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Signing web push | Key: **yes** |
| `CRON_SECRET` | Protects the cron endpoint | **Yes** |
| `CORS_ORIGINS` | Allowed frontends | No |
| `ANTHROPIC_API_KEY` | AI drafts (optional) | **Yes** |
| `APP_TIMEZONE` / `NOTIFY_FROM_HOUR` | Reminder timing (Asia/Kolkata, 9) | No |
| `REMINDER_LOOP` / `CHECK_INTERVAL_SECONDS` | In-process loop (off in prod) | No |

> **Warning:** never change `TOKEN_ENCRYPTION_KEY` (it disconnects everyone's Gmail) or `VAPID_PRIVATE_KEY` (it breaks everyone's browser notifications).

---

## 17. Performance, scaling, rate limiting and caching

### What's already done
| Technique | Where |
|---|---|
| **Index** on `collabs(user_id)` | Fast per-user queries |
| **Connection pool** (1–5) plus Neon's PgBouncer | No connection setup per request |
| **Cached public keys** | Token verification without calling Google |
| **CDN** for the frontend | Static files served from near the user |
| **Low AI effort** | Faster, cheaper drafts |
| **Blocking work off the event loop** | `asyncio.to_thread` for push sending |
| **Stateless backend** | Any instance can serve any request, so it scales horizontally |

### How many users can it handle?
- **Today (free tier):** comfortably hundreds of active users, since each request is a small indexed query.
- **The real limits, in order:**
  1. The Gmail unverified-app **cap of 100 users**.
  2. Render free's 0.1 CPU and cold starts.
  3. The Neon free tier's compute hours.
- **To scale:**
  1. Paid always-on instance.
  2. More instances behind a load balancer (possible because the app is stateless).
  3. A bigger Neon plan with read replicas.
  4. Redis for caching and rate limits.
  5. A queue for notifications.
  6. Google verification.

### Rate limiting (not built yet; know how you'd do it)
**What:** a cap on requests per user per time window, for example 10 AI drafts per minute.
**Why:** it stops abuse, protects costs (AI and SMS are paid per use) and keeps the service fair.
**How:**
- `slowapi` on FastAPI, keyed by **user uid** (better than IP, since many users can share an IP);
- in-memory storage while there's one server, **Redis** when there are several, so the limits are shared;
- return **429 Too Many Requests** with a `Retry-After` header.

**Algorithms:**
- **Fixed window:** a counter per minute.
- **Sliding window:** smoother.
- **Token bucket:** allows short bursts.

**Firebase already rate-limits OTP SMS** (the `too-many-requests` error).

### Caching (and why there's little of it)
- **What's cached today:** frontend files on Vercel's CDN, and Google's public keys in Firebase Admin.
- **Not cached:** user data, which is small, user-specific and changes often. A single indexed query is already fast, and a cache would add staleness bugs for little gain.
- **If needed:** Redis for drafts (key: deal + intent + tone + updated-at), with a TTL and invalidation on edit.

### Interview questions

**Q: How did you optimise queries?**
A: An index on `user_id` for the most common query. Every user-facing query selects by primary key or by the indexed `user_id`, with no N+1 patterns. Connection pooling avoids connection setup. And "overdue" is calculated rather than updated by a job. One honest gap: the reminder job filters by `status` and `due_date`, which aren't indexed, so it scans the table. That's fine at this size, and at scale I'd add an index on `(status, due_date)`.

**Q: What is an N+1 query problem?**
A: Fetching a list with 1 query, then running 1 more query per item, so 101 queries for 100 items. The fix is one query with a JOIN or `WHERE id IN (...)`. My list endpoint is one query.

**Q: How would you scale to 100,000 users?**
A:
1. Paid instances behind a load balancer; the backend is stateless, so add more.
2. A bigger Postgres plan, with read replicas for reads.
3. Redis for rate limits and caching.
4. A queue plus workers for notifications and emails.
5. Monitoring (Sentry, metrics) and auto-scaling, for example a Kubernetes HPA.
6. Google OAuth verification.

**Q: Vertical or horizontal scaling?**
A: Vertical means a bigger machine: simple, but there's a ceiling. Horizontal means more machines: no ceiling, but the app must be stateless. Mine is stateless (no sessions or files on the server), so horizontal scaling works.

**Q: Your mentor said rate limiting would fix slow OTP. Is that right?**
A: Rate limiting doesn't make things faster; it blocks extra requests. The OTP delay comes from reCAPTCHA loading and SMS delivery. Preloading reCAPTCHA helps with speed. Rate limiting is still worth adding, but for abuse and cost protection.

---

## 18. Bugs I fixed (stories for interviews)

Use the **STAR** format: Situation, Task, Action, Result.

### Bug 1: Logged out after every page reload
- **Situation:** test users were sent back to the login page after connecting Gmail, which redirects the browser away and back, so the page reloads.
- **Cause:** on reload, the Firebase SDK takes a moment to restore the session from storage. My code asked "who's logged in?" before that finished, got `null`, and showed the login screen.
- **Action:** wait for Firebase's `authStateReady()` before checking the user or getting a token.
- **Result:** sessions survive reloads and the Gmail redirect.
- **Lesson:** async initialisation means you wait for "ready" before reading state.

### Bug 2: "Couldn't verify your number" on phone login
- **Situation:** OTP sometimes failed with a generic message.
- **Cause:** a used or failed reCAPTCHA can't be reused, and the real Firebase error code was hidden behind a generic message.
- **Action:**
  - reset the reCAPTCHA after every failure;
  - map each Firebase error code (invalid code, expired, too many requests, captcha failed, SMS not allowed) to a clear message;
  - log the real code.
- **Result:** retries work, and errors are clear and debuggable.
- **Lesson:** never swallow error details; show users a friendly message but keep the real cause.

### Bug 3: Cron calls rejected
- **Cause:** the secret pasted into cron-job.org had extra spaces or line breaks.
- **Action:** trim whitespace and accept a lowercase "bearer", while still comparing the secret in constant time.
- **Lesson:** be strict about security but forgiving about formatting.

### Design decision: making Postgres work behind Neon's pooler
- **Problem to avoid:** PgBouncer in transaction mode hands each query to any free database connection, so prepared statements made on one connection may not exist on the next. That gives random errors.
- **Action:** turned prepared statements off with `prepare_threshold=None`, and added `check_connection` because free hosts drop idle connections.
- **Lesson:** read how your infrastructure behaves (poolers, sleeping hosts) and configure for it up front.

---

## 19. Limitations and future improvements

Saying these unprompted shows maturity.

| Limitation | Improvement |
|---|---|
| No rate limiting | `slowapi` (+ Redis) on draft and send endpoints |
| Few automated tests | pytest for every endpoint, plus **permission tests** ("user B gets 404 on A's deal") |
| Schema managed in code | Alembic migrations |
| No monitoring | Sentry for errors, uptime alerts, structured logs |
| Free-tier cold starts | Paid always-on instance |
| Each request runs a small "legacy data" check (`claim_legacy_data`) | Remove it now that v1 data is migrated, saving a query per request |
| Notifications sent one by one | Queue (Redis/SQS) + workers |
| Reminder query scans the table (`status`, `due_date` not indexed) | Index on `(status, due_date)` once there's a lot of data |
| Gmail app unverified (100-user cap) | Complete Google verification, custom domain |
| AI is a workflow, not an agent | Detect brand replies via the Gmail thread ID and suggest the next action |
| Types duplicated in frontend and backend | Generate TS types from OpenAPI |
| No CI | GitHub Actions: lint, test, build on every pull request |
| Single region | Fine for India; add a CDN for the API or multiple regions if global |

---

## 20. Kubernetes (learning setup)

The `k8s/` folder runs the backend on a local Kubernetes cluster (see `k8s/README.md`).

| Render today | Kubernetes equivalent |
|---|---|
| Build step | `Dockerfile` → image |
| Web service, auto-restart | **Deployment** (2 replicas, self-healing) |
| Health check | **readiness/liveness probes** on `/api/health` |
| URL / load balancing | **Service** (and Ingress for the internet) |
| Env vars | **ConfigMap** (plain) + **Secret** (sensitive) |
| cron-job.org | **CronJob** every 10 minutes |
| Scaling | **HPA** (2–5 pods by CPU) |
| Deploys | **Rolling update** + `rollout undo` |

**Interview answer:** "Production runs on Render because it's one small service. To learn Kubernetes, I containerised the backend and deployed it to a local cluster with a Deployment, probes, a Service, a ConfigMap and Secret, a CronJob replacing cron-job.org, and an HPA. I practised self-healing, rolling updates and rollbacks."

---

## 21. Numbers to remember

| Thing | Number |
|---|---|
| Firebase ID token lifetime | 1 hour |
| Gmail access token lifetime | About 1 hour |
| OAuth state expiry | 15 minutes |
| OAuth state size | 32 random bytes |
| Cron frequency | Every 10 minutes |
| Local reminder loop | Every 15 minutes (900 s) |
| Morning cut-off for "due today" pings | 9 a.m. IST |
| DB pool | 1–5 connections |
| Email subject / body limit | 300 / 20,000 characters |
| AI email length | 80–160 words |
| Neon free storage | 0.5 GB (about 500k deals at ~1 KB each) |
| Render free | 512 MB RAM, 0.1 CPU, sleeps after 15 min, 30–60 s cold start |
| Unverified Gmail app cap | 100 users |
| Tables | 6 |
| Endpoints | 20 |

---

## 22. Glossary

| Term | Simple meaning |
|---|---|
| **API** | A set of URLs a program can call to get or change data |
| **REST** | A style of API: resources as URLs, HTTP methods as actions |
| **JSON** | A text format for data: `{"key": "value"}` |
| **JWT** | A signed token with claims inside (`header.payload.signature`) |
| **OAuth 2.0** | A standard for giving an app limited access to your account without your password |
| **PKCE** | An OAuth add-on that makes stolen authorization codes useless |
| **Scope** | Exactly which permission an app gets (for example `gmail.send`) |
| **CORS** | The browser rule about which sites may call your API |
| **CSRF** | Tricking a browser into making an unwanted request |
| **IDOR** | Accessing someone else's data by changing an ID |
| **SQL injection** | Smuggling SQL commands inside user input |
| **Index** | A lookup structure that makes queries fast |
| **Connection pool** | Reusable open database connections |
| **PgBouncer** | A connection pooler that sits in front of Postgres |
| **Upsert** | Insert, or update if the row already exists |
| **Idempotent** | Repeating it has the same effect as doing it once |
| **Fernet** | Symmetric encryption (AES + HMAC) from Python's `cryptography` library |
| **VAPID** | A key pair that proves which server sends web push |
| **FCM** | Firebase Cloud Messaging: push for Android |
| **Service worker** | A background browser script that handles push |
| **Cron** | Running something on a schedule |
| **CDN** | Servers worldwide that serve your files from near the user |
| **Cold start** | Delay while a sleeping server boots |
| **ASGI / uvicorn** | The standard and the server that run async Python web apps |
| **Pydantic** | A Python library that validates data using type hints |
| **Dependency (FastAPI)** | A reusable function a route declares (like `current_user`), which FastAPI runs first |
| **Graceful degradation** | When part of the system fails, the app still works in a simpler way |
| **Structured output** | Forcing an AI's reply to match a JSON schema |
| **Stateless** | The server keeps no per-user memory between requests |

---

## 23. Final revision: top 25 questions

1. **Explain the project in 30 seconds.** Section 1.
2. **Draw the architecture.** Section 4.
3. **Walk through one request end to end.** Section 6.
4. **How does login work?** Firebase JWT → `verify_id_token` → uid.
5. **Authentication versus authorization?** The token proves who you are; `WHERE user_id = ?` limits what you can access.
6. **How do you stop users seeing each other's data?** Scoped queries; another user's data returns 404 (IDOR).
7. **How do you prevent SQL injection?** Parameterized queries.
8. **Explain your schema.** 6 tables; collabs indexed by user_id.
9. **Why the index? What's a connection pool?** Section 9.
10. **Explain OAuth with state and PKCE.** Section 11.
11. **Why encrypt the refresh token?** Defence in depth; the key is stored separately.
12. **Access versus refresh token?** About 1 hour per call versus long-lived (stored encrypted).
13. **How does the AI agent work?** Facts in → system prompt → JSON schema → fallback.
14. **How do you stop hallucinations?** Real facts only, a rule against inventing, human review.
15. **What if the AI fails?** A template plus a note; always returns 200.
16. **How do reminders work?** Cron → query → push → `notified_for`.
17. **What does idempotent mean? Give an example.** The cron job and the push-subscribe upsert.
18. **How is the cron endpoint secured?** A secret, constant-time compare, 404 when unset.
19. **How did you deploy?** Vercel + Render + Neon + cron-job.org, auto-deploy on push.
20. **What's a cold start?** Free-tier sleep; fix with a paid instance.
21. **How many users can it handle, and how would you scale?** Section 17.
22. **Rate limiting and caching: what and how?** Section 17.
23. **The hardest bug?** Logged out after reload → `authStateReady()` (Section 18).
24. **What would you improve?** Pick 3 from Section 19: tests, rate limiting, monitoring.
25. **Why these technologies?** Section 3.

**The final test:** close this document, draw the architecture on paper, and explain the whole project out loud in 5 minutes. If you can, you're ready.
