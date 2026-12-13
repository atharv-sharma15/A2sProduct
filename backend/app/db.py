"""SQLite storage. v1 is single-user: one profile row, many collabs."""

import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, Optional

from .models import Collab, CollabIn, Profile

DB_PATH = Path(os.getenv("DB_PATH", Path(__file__).resolve().parent.parent / "data.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    handle TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS collabs (
    id TEXT PRIMARY KEY,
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
    last_emailed_at TEXT
);
"""

COLLAB_FIELDS = [
    "brand_name", "contact_name", "contact_email", "contact_phone", "platform",
    "deliverable", "amount", "due_date", "status", "notes",
]


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with connect() as c:
        c.executescript(SCHEMA)


# ---- profile ----

def get_profile() -> Optional[Profile]:
    with connect() as c:
        row = c.execute("SELECT name, email, handle FROM profile WHERE id = 1").fetchone()
    return Profile(**dict(row)) if row else None


def save_profile(p: Profile) -> Profile:
    with connect() as c:
        c.execute(
            "INSERT INTO profile (id, name, email, handle) VALUES (1, ?, ?, ?) "
            "ON CONFLICT(id) DO UPDATE SET name = excluded.name, email = excluded.email, handle = excluded.handle",
            (p.name, p.email, p.handle),
        )
    return p


# ---- collabs ----

def _row_to_collab(row: sqlite3.Row) -> Collab:
    return Collab(**dict(row))


def _values(data: CollabIn) -> list:
    d = data.model_dump()
    d["due_date"] = d["due_date"].isoformat() if d["due_date"] else None
    return [d[f] for f in COLLAB_FIELDS]


def list_collabs() -> list[Collab]:
    with connect() as c:
        rows = c.execute("SELECT * FROM collabs ORDER BY created_at DESC").fetchall()
    return [_row_to_collab(r) for r in rows]


def get_collab(collab_id: str) -> Optional[Collab]:
    with connect() as c:
        row = c.execute("SELECT * FROM collabs WHERE id = ?", (collab_id,)).fetchone()
    return _row_to_collab(row) if row else None


def create_collab(data: CollabIn) -> Collab:
    collab_id = str(uuid.uuid4())
    created = now()
    paid_at = created if data.status == "paid" else None
    cols = ", ".join(["id", *COLLAB_FIELDS, "created_at", "paid_at"])
    marks = ", ".join("?" * (len(COLLAB_FIELDS) + 3))
    with connect() as c:
        c.execute(
            f"INSERT INTO collabs ({cols}) VALUES ({marks})",
            [collab_id, *_values(data), created, paid_at],
        )
    return get_collab(collab_id)  # type: ignore[return-value]


def update_collab(collab_id: str, data: CollabIn) -> Optional[Collab]:
    existing = get_collab(collab_id)
    if not existing:
        return None
    if data.status == "paid":
        paid_at = existing.paid_at or now()
    else:
        paid_at = None
    sets = ", ".join(f"{f} = ?" for f in COLLAB_FIELDS)
    with connect() as c:
        c.execute(
            f"UPDATE collabs SET {sets}, paid_at = ? WHERE id = ?",
            [*_values(data), paid_at, collab_id],
        )
    return get_collab(collab_id)


def mark_emailed(collab_id: str) -> Optional[Collab]:
    with connect() as c:
        c.execute("UPDATE collabs SET last_emailed_at = ? WHERE id = ?", (now(), collab_id))
    return get_collab(collab_id)


def delete_collab(collab_id: str) -> bool:
    with connect() as c:
        cur = c.execute("DELETE FROM collabs WHERE id = ?", (collab_id,))
    return cur.rowcount > 0
