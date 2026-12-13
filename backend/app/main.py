import os
from contextlib import asynccontextmanager
from datetime import date

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, HTTPException, Response  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402

from . import db  # noqa: E402
from .drafting import draft_email  # noqa: E402
from .models import Collab, CollabIn, Draft, DraftRequest, Profile  # noqa: E402


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    yield


app = FastAPI(title="A2S Creator Collabs API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:3000").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


# ---- profile ----

@app.get("/api/profile", response_model=Profile | None)
def read_profile():
    return db.get_profile()


@app.put("/api/profile", response_model=Profile)
def write_profile(p: Profile):
    return db.save_profile(p)


# ---- collabs ----

@app.get("/api/collabs", response_model=list[Collab])
def read_collabs():
    return db.list_collabs()


@app.post("/api/collabs", response_model=Collab, status_code=201)
def add_collab(data: CollabIn):
    return db.create_collab(data)


@app.put("/api/collabs/{collab_id}", response_model=Collab)
def edit_collab(collab_id: str, data: CollabIn):
    c = db.update_collab(collab_id, data)
    if not c:
        raise HTTPException(404, "Collab not found")
    return c


@app.delete("/api/collabs/{collab_id}", status_code=204)
def remove_collab(collab_id: str):
    if not db.delete_collab(collab_id):
        raise HTTPException(404, "Collab not found")
    return Response(status_code=204)


@app.post("/api/collabs/{collab_id}/emailed", response_model=Collab)
def collab_emailed(collab_id: str):
    c = db.mark_emailed(collab_id)
    if not c:
        raise HTTPException(404, "Collab not found")
    return c


# ---- email agent ----

@app.post("/api/draft", response_model=Draft)
def make_draft(req: DraftRequest):
    collab = db.get_collab(req.collab_id)
    if not collab:
        raise HTTPException(404, "Collab not found")
    profile = db.get_profile()
    if not profile:
        raise HTTPException(400, "Set up your profile first")
    return draft_email(collab, profile, req.intent, req.tone, req.instruction, req.today or date.today())
