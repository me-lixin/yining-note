from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.deps import error_response, get_current_user
from app.models import Note, NoteVersion, User
from app.schemas import NoteOut, NoteVersionOut, NoteVersionSummary
from app.services.events import publish_note, publish_tree
from app.services.notes import make_excerpt
from app.services.versions import snapshot_note

router = APIRouter(prefix="/api/notes", tags=["versions"])


def _owned_note(db: DbSession, user_id: str, note_id: str) -> Note | None:
    return (
        db.query(Note)
        .filter(Note.id == note_id, Note.user_id == user_id, Note.deleted_at.is_(None))
        .first()
    )


@router.get("/{note_id}/versions", response_model=list[NoteVersionSummary])
def list_versions(
    note_id: str,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _owned_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    rows = (
        db.query(NoteVersion)
        .filter(NoteVersion.note_id == note_id)
        .order_by(NoteVersion.created_at.desc())
        .all()
    )
    return [NoteVersionSummary.model_validate(r) for r in rows]


@router.get("/{note_id}/versions/{vid}", response_model=NoteVersionOut)
def get_version(
    note_id: str,
    vid: str,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _owned_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    ver = (
        db.query(NoteVersion)
        .filter(NoteVersion.id == vid, NoteVersion.note_id == note_id)
        .first()
    )
    if ver is None:
        return error_response(404, "not_found", "Version not found")
    return NoteVersionOut.model_validate(ver)


@router.post("/{note_id}/versions/{vid}/restore", response_model=NoteOut)
def restore_version(
    note_id: str,
    vid: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _owned_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    ver = (
        db.query(NoteVersion)
        .filter(NoteVersion.id == vid, NoteVersion.note_id == note_id)
        .first()
    )
    if ver is None:
        return error_response(404, "not_found", "Version not found")

    snapshot_note(db, note)
    note.title = ver.title
    note.content = ver.content
    note.excerpt = make_excerpt(ver.content)
    note.version = note.version + 1
    db.commit()
    db.refresh(note)
    cid = request.headers.get("X-Client-Id")
    publish_tree(user.id, cid)
    publish_note(user.id, note.id, note.version, cid)
    return NoteOut.model_validate(note)
