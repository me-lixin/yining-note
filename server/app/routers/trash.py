from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.deps import error_response, get_current_user
from app.models import Note, User
from app.schemas import NoteOut, TrashNoteOut
from app.services.events import publish_note, publish_tree

router = APIRouter(tags=["trash"])


def _trashed_note(db: DbSession, user_id: str, note_id: str) -> Note | None:
    return (
        db.query(Note)
        .filter(
            Note.id == note_id,
            Note.user_id == user_id,
            Note.deleted_at.is_not(None),
        )
        .first()
    )


@router.get("/api/trash", response_model=list[TrashNoteOut])
def list_trash(
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    notes = (
        db.query(Note)
        .filter(Note.user_id == user.id, Note.deleted_at.is_not(None))
        .order_by(Note.deleted_at.desc(), Note.id.desc())
        .all()
    )
    return [TrashNoteOut.model_validate(n) for n in notes]


@router.post("/api/notes/{note_id}/restore", response_model=NoteOut)
def restore_note(
    note_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _trashed_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    note.deleted_at = None
    db.commit()
    db.refresh(note)
    cid = request.headers.get("X-Client-Id")
    publish_tree(user.id, cid)
    publish_note(user.id, note.id, note.version, cid)
    return NoteOut.model_validate(note)


@router.delete("/api/trash/{note_id}", status_code=204)
def purge_note(
    note_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _trashed_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    db.delete(note)
    db.commit()
    publish_tree(user.id, request.headers.get("X-Client-Id"))
    return Response(status_code=204)


@router.delete("/api/trash", status_code=204)
def empty_trash(
    request: Request,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    notes = (
        db.query(Note)
        .filter(Note.user_id == user.id, Note.deleted_at.is_not(None))
        .all()
    )
    for note in notes:
        db.delete(note)
    db.commit()
    publish_tree(user.id, request.headers.get("X-Client-Id"))
    return Response(status_code=204)
