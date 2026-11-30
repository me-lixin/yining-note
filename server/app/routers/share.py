import secrets

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.deps import error_response, get_current_user
from app.models import Note, User
from app.timeutil import to_utc_iso

router = APIRouter(tags=["share"])


class ShareStateOut(BaseModel):
    enabled: bool
    url: str | None = None


class PublicShareOut(BaseModel):
    title: str
    content: str
    updated_at: str


def _share_url(token: str) -> str:
    return f"/s/{token}"


def _get_owned_active_note(db: DbSession, user_id: str, note_id: str) -> Note | None:
    return (
        db.query(Note)
        .filter(Note.id == note_id, Note.user_id == user_id, Note.deleted_at.is_(None))
        .first()
    )


def _new_token(db: DbSession) -> str:
    for _ in range(8):
        token = secrets.token_urlsafe(18)[:24]
        exists = db.query(Note.id).filter(Note.share_token == token).first()
        if exists is None:
            return token
    raise RuntimeError("Failed to allocate share token")


@router.get("/api/notes/{note_id}/share", response_model=ShareStateOut)
def get_share(
    note_id: str,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _get_owned_active_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    url = _share_url(note.share_token) if note.share_token else None
    return ShareStateOut(enabled=bool(note.is_shared and note.share_token), url=url)


@router.post("/api/notes/{note_id}/share", response_model=ShareStateOut)
def enable_share(
    note_id: str,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _get_owned_active_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    if not note.share_token:
        note.share_token = _new_token(db)
    note.is_shared = True
    db.commit()
    db.refresh(note)
    return ShareStateOut(enabled=True, url=_share_url(note.share_token))


@router.delete("/api/notes/{note_id}/share", response_model=ShareStateOut)
def disable_share(
    note_id: str,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _get_owned_active_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    note.is_shared = False
    db.commit()
    db.refresh(note)
    url = _share_url(note.share_token) if note.share_token else None
    return ShareStateOut(enabled=False, url=url)


@router.get("/api/public/shares/{token}", response_model=PublicShareOut)
def read_public_share(
    token: str,
    db: DbSession = Depends(get_db),
):
    note = (
        db.query(Note)
        .filter(
            Note.share_token == token,
            Note.is_shared.is_(True),
            Note.deleted_at.is_(None),
        )
        .first()
    )
    if note is None:
        return error_response(404, "not_found", "Share not found")
    return PublicShareOut(
        title=note.title,
        content=note.content,
        updated_at=to_utc_iso(note.updated_at) if note.updated_at else "",
    )
