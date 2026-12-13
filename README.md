# A2S: brand deals for creators (v1)

For YouTube / Instagram / Facebook creators: track every brand collab (brand, contact, email/phone,
amount, payment due date, status) and let an AI email agent draft payment reminders, follow-ups and
thank-yous. One tap opens the draft in **your own Gmail**, ready to send.

```
frontend/   Next.js 16 + Tailwind (mobile-first UI)
backend/    FastAPI + SQLite + Claude (email agent)
```

## Run it

**Backend** (port 8000)
```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env          # optional: add ANTHROPIC_API_KEY for AI drafts
.venv/bin/uvicorn app.main:app --reload --port 8000
```
API docs: http://localhost:8000/docs

**Frontend** (port 3000)
```bash
cd frontend
npm install
cp .env.example .env.local    # change the URL if the backend runs on another port
npm run dev
```
Open http://localhost:3000 (best in mobile view in DevTools).

### AI drafting
Drafts use Claude (`claude-opus-5-5`). Credentials: run `ant auth login` once, or set
`ANTHROPIC_API_KEY` in `backend/.env`. With no credentials the agent still works, using built-in templates.

## API

| Method | Path | What |
|---|---|---|
| GET/PUT | `/api/profile` | Creator name, Gmail, handle |
| GET/POST | `/api/collabs` | List / add collabs |
| PUT/DELETE | `/api/collabs/{id}` | Edit (incl. mark paid) / delete |
| POST | `/api/collabs/{id}/emailed` | Record that an email was sent |
| POST | `/api/draft` | Email agent: `{collabId, intent, tone, instruction}` → `{subject, body}` |

## v1 limits / next steps
- Single user, no login. Next: phone OTP / Google sign-in, per-user data.
- Emails open in Gmail compose (no Gmail permissions needed). Next: Gmail API (OAuth) to
  send directly, track replies, and auto-schedule reminders for overdue payments.
- SQLite file at `backend/data.db`. Swap for Postgres when deploying.
