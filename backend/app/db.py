"""Storage. Every row belongs to a user (their Firebase uid).

Postgres when DATABASE_URL is set (production, e.g. Neon), otherwise a local SQLite file.
The SQL is written once with `?` placeholders; the Postgres wrapper converts them.
"""

import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Iterator, Optional

from .models import Collab, CollabIn, Profile

DB_PATH = Path(os.getenv("DB_PATH", Path(__file__).resolve().parent.parent / "data.db"))
DATABASE_URL = os.getenv("DATABASE_URL", "")
IS_POSTGRES = DATABASE_URL.startswith(("postgres://", "postgresql://"))

# Data from the single-user v1 belongs to this placeholder until the first person logs in.
LEGACY_UID = "__legacy__"

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    handle TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS collabs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    brand_name TEXT NOT NULL,
    contact_name TEXT NOT NULL DEFAULT '',
    contact_email TEXT NOT NULL DEFAULT '',
    contact_phone TEXT NOT NULL DEFAULT '',
    platform TEXT NOT NULL DEFAULT 'Instagram',
    deliverable TEXT NOT NULL DEFAULT '',
    amount REAL NOT NULL DEFAULT 0,
    due_date TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    paid_at TEXT,
    last_emailed_at TEXT,
    notified_for TEXT,  -- the due date we already sent a push notification for
    reminders_paused INTEGER NOT NULL DEFAULT 0  -- creator said the brand replied
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,  -- web push endpoint, or the FCM token for the Android app
    data TEXT NOT NULL,  -- the browser's PushSubscription as JSON ('{}' for FCM)
    created_at TEXT NOT NULL,
    user_id TEXT,
    kind TEXT NOT NULL DEFAULT 'web'  -- 'web' | 'fcm'
);
CREATE TABLE IF NOT EXISTS gmail_accounts (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    refresh_token TEXT NOT NULL,  -- encrypted
    connected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_states (
    state TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    code_verifier TEXT NOT NULL,
    platform TEXT NOT NULL,
    expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS email_log (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    collab_id TEXT NOT NULL,
    to_addr TEXT NOT NULL,
    subject TEXT NOT NULL,
    gmail_message_id TEXT,
    gmail_thread_id TEXT,
    sent_at TEXT NOT NULL
);
"""

COLLAB_FIELDS = [
    "brand_name", "contact_name", "contact_email", "contact_phone", "platform",
    "deliverable", "amount", "due_date", "status", "notes", "reminders_paused",
]


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class _PgConnection:
    """Makes a psycopg connection look like the sqlite3 one the queries below are written for."""

    def __init__(self, conn):
        self._conn = conn

    def execute(self, sql: str, params: tuple | list = ()):
        return self._conn.execute(sql.replace("?", "%s"), params or None)

    def executescript(self, sql: str) -> None:
        self._conn.execute(sql)


_pool = None


def _pg_pool():
    global _pool
    if _pool is None:
        from psycopg.rows import dict_row
        from psycopg_pool import ConnectionPool

        _pool = ConnectionPool(
            DATABASE_URL,
            min_size=1,
            max_size=5,
            # prepare_threshold=None: works behind PgBouncer-style poolers (Neon's pooled URL)
            kwargs={"row_factory": dict_row, "prepare_threshold": None},
            check=ConnectionPool.check_connection,  # free hosts drop idle connections
            open=True,
        )
    return _pool


def close() -> None:
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


@contextmanager
def connect() -> Iterator:
    if IS_POSTGRES:
        with _pg_pool().connection() as conn:  # commits on success, rolls back on error
            yield _PgConnection(conn)
        return
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def _columns(c: sqlite3.Connection, table: str) -> set[str]:
    return {r["name"] for r in c.execute(f"PRAGMA table_info({table})")}


def init_db() -> None:
    with connect() as c:
        c.executescript(SCHEMA)
        if IS_POSTGRES:
            # Postgres databases start from the current schema: nothing to migrate
            c.execute("CREATE INDEX IF NOT EXISTS idx_collabs_user ON collabs(user_id)")
            return
        # ---- SQLite migrations from earlier versions ----
        cols = _columns(c, "collabs")
        for col, ddl in [
            ("user_id", "ALTER TABLE collabs ADD COLUMN user_id TEXT"),
            ("notified_for", "ALTER TABLE collabs ADD COLUMN notified_for TEXT"),
            ("reminders_paused", "ALTER TABLE collabs ADD COLUMN reminders_paused INTEGER NOT NULL DEFAULT 0"),
        ]:
            if col not in cols:
                c.execute(ddl)
        cols = _columns(c, "push_subscriptions")
        if "user_id" not in cols:
            c.execute("ALTER TABLE push_subscriptions ADD COLUMN user_id TEXT")
        if "kind" not in cols:
            c.execute("ALTER TABLE push_subscriptions ADD COLUMN kind TEXT NOT NULL DEFAULT 'web'")
        c.execute("CREATE INDEX IF NOT EXISTS idx_collabs_user ON collabs(user_id)")
        # v1 single-user profile -> placeholder user, claimed by the first login
        has_v1_profile = c.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='profile'"
        ).fetchone()
        if has_v1_profile:
            row = c.execute("SELECT name, email, handle FROM profile WHERE id = 1").fetchone()
            if row and not c.execute("SELECT 1 FROM users WHERE uid = ?", (LEGACY_UID,)).fetchone():
                c.execute(
                    "INSERT INTO users (uid, name, email, handle, created_at) VALUES (?, ?, ?, ?, ?)",
                    (LEGACY_UID, row["name"], row["email"], row["handle"], now()),
                )
            c.execute("DROP TABLE profile")
        c.execute("UPDATE collabs SET user_id = ? WHERE user_id IS NULL", (LEGACY_UID,))
        c.execute("DELETE FROM push_subscriptions WHERE user_id IS NULL")


def claim_legacy_data(uid: str) -> None:
    """Give data from before accounts existed to the first person who logs in."""
    with connect() as c:
        if c.execute("SELECT 1 FROM users WHERE uid = ?", (uid,)).fetchone():
            return
        if not c.execute("SELECT 1 FROM collabs WHERE user_id = ? UNION SELECT 1 FROM users WHERE uid = ?",
                         (LEGACY_UID, LEGACY_UID)).fetchone():
            return
        c.execute("UPDATE users SET uid = ? WHERE uid = ?", (uid, LEGACY_UID))
        c.execute("UPDATE collabs SET user_id = ? WHERE user_id = ?", (uid, LEGACY_UID))


# ---- profile ----

def get_profile(uid: str) -> Optional[Profile]:
    with connect() as c:
        row = c.execute("SELECT name, email, handle FROM users WHERE uid = ? AND name != ''", (uid,)).fetchone()
    return Profile(**dict(row)) if row else None


def save_profile(uid: str, p: Profile, phone: str = "") -> Profile:
    with connect() as c:
        c.execute(
            "INSERT INTO users (uid, name, email, handle, phone, created_at) VALUES (?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(uid) DO UPDATE SET name = excluded.name, email = excluded.email, handle = excluded.handle, "
            "phone = CASE WHEN excluded.phone != '' THEN excluded.phone ELSE users.phone END",
            (uid, p.name, p.email, p.handle, phone, now()),
        )
    return p


def delete_user_data(uid: str) -> None:
    with connect() as c:
        for table, col in [
            ("collabs", "user_id"), ("push_subscriptions", "user_id"), ("gmail_accounts", "user_id"),
            ("oauth_states", "user_id"), ("email_log", "user_id"), ("users", "uid"),
        ]:
            c.execute(f"DELETE FROM {table} WHERE {col} = ?", (uid,))


# ---- collabs ----

def _row_to_collab(row) -> Collab:
    d = dict(row)
    d["reminders_paused"] = bool(d.get("reminders_paused"))
    return Collab(**d)


def _values(data: CollabIn) -> list:
    d = data.model_dump()
    d["due_date"] = d["due_date"].isoformat() if d["due_date"] else None
    d["reminders_paused"] = 1 if d["reminders_paused"] else 0
    return [d[f] for f in COLLAB_FIELDS]


def list_collabs(uid: str) -> list[Collab]:
    with connect() as c:
        rows = c.execute("SELECT * FROM collabs WHERE user_id = ? ORDER BY created_at DESC", (uid,)).fetchall()
    return [_row_to_collab(r) for r in rows]


def get_collab(uid: str, collab_id: str) -> Optional[Collab]:
    with connect() as c:
        row = c.execute("SELECT * FROM collabs WHERE id = ? AND user_id = ?", (collab_id, uid)).fetchone()
    return _row_to_collab(row) if row else None


def create_collab(uid: str, data: CollabIn) -> Collab:
    collab_id = str(uuid.uuid4())
    created = now()
    paid_at = created if data.status == "paid" else None
    cols = ", ".join(["id", "user_id", *COLLAB_FIELDS, "created_at", "paid_at"])
    marks = ", ".join("?" * (len(COLLAB_FIELDS) + 4))
    with connect() as c:
        c.execute(
            f"INSERT INTO collabs ({cols}) VALUES ({marks})",
            [collab_id, uid, *_values(data), created, paid_at],
        )
    return get_collab(uid, collab_id)  # type: ignore[return-value]


def update_collab(uid: str, collab_id: str, data: CollabIn) -> Optional[Collab]:
    existing = get_collab(uid, collab_id)
    if not existing:
        return None
    paid_at = (existing.paid_at or now()) if data.status == "paid" else None
    sets = ", ".join(f"{f} = ?" for f in COLLAB_FIELDS)
    with connect() as c:
        c.execute(
            f"UPDATE collabs SET {sets}, paid_at = ? WHERE id = ? AND user_id = ?",
            [*_values(data), paid_at, collab_id, uid],
        )
    return get_collab(uid, collab_id)


def mark_emailed(uid: str, collab_id: str) -> Optional[Collab]:
    with connect() as c:
        c.execute("UPDATE collabs SET last_emailed_at = ? WHERE id = ? AND user_id = ?", (now(), collab_id, uid))
    return get_collab(uid, collab_id)


def delete_collab(uid: str, collab_id: str) -> bool:
    with connect() as c:
        cur = c.execute("DELETE FROM collabs WHERE id = ? AND user_id = ?", (collab_id, uid))
    return cur.rowcount > 0


# ---- due-date notifications ----

def collabs_needing_notification(today: str) -> list[tuple[str, Collab]]:
    """(user_id, collab) for pending collabs whose due date has arrived and weren't notified for it yet."""
    with connect() as c:
        rows = c.execute(
            "SELECT * FROM collabs WHERE status = 'pending' AND reminders_paused = 0 AND due_date IS NOT NULL "
            "AND due_date <= ? AND (notified_for IS NULL OR notified_for != due_date) AND user_id != ? "
            "ORDER BY due_date",
            (today, LEGACY_UID),
        ).fetchall()
    return [(r["user_id"], _row_to_collab(r)) for r in rows]


def mark_notified(collab_id: str, due_date: str) -> None:
    with connect() as c:
        c.execute("UPDATE collabs SET notified_for = ? WHERE id = ?", (due_date, collab_id))


def save_subscription(uid: str, endpoint: str, data: str, kind: str = "web") -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO push_subscriptions (endpoint, data, created_at, user_id, kind) VALUES (?, ?, ?, ?, ?) "
            "ON CONFLICT(endpoint) DO UPDATE SET data = excluded.data, user_id = excluded.user_id, kind = excluded.kind",
            (endpoint, data, now(), uid, kind),
        )


def list_subscriptions(uid: str) -> list[tuple[str, str, str]]:
    """(endpoint, data, kind) for one user's devices."""
    with connect() as c:
        return [
            (r["endpoint"], r["data"], r["kind"])
            for r in c.execute("SELECT endpoint, data, kind FROM push_subscriptions WHERE user_id = ?", (uid,))
        ]


def delete_subscription(endpoint: str) -> None:
    with connect() as c:
        c.execute("DELETE FROM push_subscriptions WHERE endpoint = ?", (endpoint,))


# ---- Gmail ----

def save_gmail_account(uid: str, email: str, encrypted_refresh_token: str) -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO gmail_accounts (user_id, email, refresh_token, connected_at) VALUES (?, ?, ?, ?) "
            "ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, refresh_token = excluded.refresh_token, "
            "connected_at = excluded.connected_at",
            (uid, email, encrypted_refresh_token, now()),
        )


def get_gmail_account(uid: str) -> Optional[dict]:
    with connect() as c:
        row = c.execute("SELECT * FROM gmail_accounts WHERE user_id = ?", (uid,)).fetchone()
    return dict(row) if row else None


def delete_gmail_account(uid: str) -> None:
    with connect() as c:
        c.execute("DELETE FROM gmail_accounts WHERE user_id = ?", (uid,))


def save_oauth_state(state: str, uid: str, code_verifier: str, platform: str) -> None:
    expires = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat(timespec="seconds")
    with connect() as c:
        c.execute("DELETE FROM oauth_states WHERE expires_at < ?", (now(),))
        c.execute(
            "INSERT INTO oauth_states (state, user_id, code_verifier, platform, expires_at) VALUES (?, ?, ?, ?, ?)",
            (state, uid, code_verifier, platform, expires),
        )


def pop_oauth_state(state: str) -> Optional[dict]:
    """Fetch and delete a pending Gmail connection; None if unknown or expired."""
    with connect() as c:
        row = c.execute("SELECT * FROM oauth_states WHERE state = ? AND expires_at >= ?", (state, now())).fetchone()
        c.execute("DELETE FROM oauth_states WHERE state = ?", (state,))
    return dict(row) if row else None


def log_email(uid: str, collab_id: str, to: str, subject: str, message_id: str, thread_id: str) -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO email_log (id, user_id, collab_id, to_addr, subject, gmail_message_id, gmail_thread_id, sent_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), uid, collab_id, to, subject, message_id, thread_id, now()),
        )
