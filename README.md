# A2S: brand deals for creators

For YouTube / Instagram / Facebook creators: track every brand collab (brand, contact, email/phone,
amount, payment due date, status), get a notification when a payment is due, and let an AI email agent
write the reminder and send it from **your own Gmail** in one tap.

```
frontend/   Next.js 16 + Tailwind, static export, packaged for Android with Capacitor
backend/    FastAPI + SQLite: accounts, collabs, Claude email agent, Gmail sending, reminders
```

## Run locally

**Backend**
```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env            # fill in what you have; see "Setup" below
.venv/bin/uvicorn app.main:app --reload --port 8001
```
API docs: http://localhost:8001/docs

**Frontend**
```bash
cd frontend
npm install
cp .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:8001
npm run dev                     # http://localhost:3000
```

**Without Firebase yet?** Set `AUTH_DEV_MODE=true` (backend) and `NEXT_PUBLIC_AUTH_DEV_MODE=true`
(frontend): any phone number logs in, OTP is `123456`. Never enable it on a public server.

## Setup

### 1. Firebase (login + Android notifications)
1. Create a project at console.firebase.google.com.
2. **Authentication → Sign-in method:** enable **Phone** and **Google**. Under Authentication → Settings →
   Authorized domains, add your web domain.
3. **Add a Web app:** copy its config into `frontend/.env.local` (`NEXT_PUBLIC_FIREBASE_*`).
4. **Add an Android app** with package name `app.a2s.creator`. Add your SHA-1 and SHA-256 fingerprints
   (debug key: `cd frontend/android && ./gradlew signingReport`; later also the Play Console's app signing key).
   Download `google-services.json` into `frontend/android/app/`.
5. **Project settings → Service accounts → Generate new private key:** save the JSON outside the repo and set
   `FIREBASE_SERVICE_ACCOUNT=/path/to/it.json` in `backend/.env`.
6. Phone OTP needs the Blaze (pay-as-you-go) plan; SMS is billed per message.

### 2. Gmail sending
1. In the same Google Cloud project (console.cloud.google.com): **enable the Gmail API**.
2. **OAuth consent screen:** app name, support email, privacy policy URL, and the scope
   `https://www.googleapis.com/auth/gmail.send`. While in **Testing**, add testers' Gmail addresses (up to 100).
3. **Credentials → Create OAuth client ID → Web application.** Authorized redirect URI:
   `http://localhost:8001/api/gmail/callback` (and later `https://api.yourdomain.com/api/gmail/callback`).
4. Put `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` and a `TOKEN_ENCRYPTION_KEY` in `backend/.env`.
5. Before the public launch, submit the consent screen for **verification**. `gmail.send` is a *sensitive*
   scope: Google reviews it (a demo video of the feature is needed) but no paid security assessment.

### 3. Android app
Needs Android Studio (includes Java and the Android SDK).
```bash
cd frontend
# For the emulator, point at your Mac: NEXT_PUBLIC_API_URL=http://10.0.2.2:8001 in .env.local
npm run android:sync     # builds the web app and copies it into android/
npm run android:open     # opens Android Studio → Run ▶
```
For release: Android Studio → Build → Generate Signed App Bundle (.aab) → upload to the Play Console.

## How the email agent works
1. The creator picks a brand, the email type (payment reminder, follow-up, thank-you, custom), a tone,
   and an optional note.
2. `POST /api/draft` loads that collab and profile and gives Claude (`claude-opus-5-5`) a fact sheet
   with fixed rules: creator's voice, 80–160 words, never invent facts. Claude must answer in a fixed
   `{subject, body}` format. If the AI isn't available, a built-in template is used.
3. The creator edits the draft, then:
   - **Gmail connected:** *Send email* → `POST /api/gmail/send` sends it from their Gmail via the Gmail API
     (send permission only; the app can't read the inbox).
   - **Not connected:** opens a ready-to-send draft in Gmail / mail app / WhatsApp.
4. Replies land in the creator's inbox. Tapping **Brand replied** pauses that collab's due-date reminders;
   marking it **Paid** stops them for good.

## Due-date reminders
The backend checks every 15 minutes. When a pending payment's due date arrives (from 9am) or is overdue,
the owner's devices get a notification: Firebase Cloud Messaging for the Android app, Web Push for browsers.
Tapping it opens the email agent for that brand.

## API (all routes except health, push key and the Gmail callback need `Authorization: Bearer <Firebase ID token>`)

| Method | Path | What |
|---|---|---|
| GET/PUT | `/api/profile` | Name, Gmail, handle |
| DELETE | `/api/me` | Delete account and all data |
| GET/POST | `/api/collabs` | List / add collabs |
| PUT/DELETE | `/api/collabs/{id}` | Edit (paid, brand replied) / delete |
| POST | `/api/draft` | Email agent: write a draft |
| GET | `/api/gmail/status` | Is Gmail connected |
| POST | `/api/gmail/auth-url` | Start connecting Gmail |
| GET | `/api/gmail/callback` | Google returns here |
| POST | `/api/gmail/send` | Send a draft from the creator's Gmail |
| POST | `/api/gmail/disconnect` | Revoke and forget Gmail |
| POST | `/api/push/subscribe` · `/api/push/fcm` | Register a browser / Android device for reminders |

## Before launching on Play Store
- [ ] Host the backend on https (and move SQLite → Postgres); set `NEXT_PUBLIC_API_URL` to it
- [ ] Turn off `AUTH_DEV_MODE` everywhere
- [ ] Privacy policy + terms pages (`NEXT_PUBLIC_PRIVACY_URL`, `NEXT_PUBLIC_TERMS_URL`)
- [ ] Google OAuth verification for `gmail.send`
- [ ] Play Console: Data safety form (phone, email, brand contacts, Gmail send), account deletion URL, app icon and screenshots
