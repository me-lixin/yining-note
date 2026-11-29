from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import update
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.deps import error_response, get_current_user
from app.models import Folder, Note, User
from app.schemas import NoteCreate, NoteListItem, NoteMove, NoteOut, NoteUpdate
from app.services.events import publish_note, publish_tree
from app.services.notes import make_excerpt
from app.services.versions import snapshot_note


def _client_id(request: Request) -> str | None:
    return request.headers.get("X-Client-Id")

router = APIRouter(prefix="/api/notes", tags=["notes"])

CONTENT_MAX_BYTES = 5 * 1024 * 1024
PAGE_SIZE = 100


def _get_owned_folder(db: DbSession, user_id: str, folder_id: str) -> Folder | None:
    return (
        db.query(Folder)
        .filter(Folder.id == folder_id, Folder.user_id == user_id)
        .first()
    )


def _get_owned_note(
    db: DbSession,
    user_id: str,
    note_id: str,
    *,
    include_deleted: bool = False,
) -> Note | None:
    q = db.query(Note).filter(Note.id == note_id, Note.user_id == user_id)
    if not include_deleted:
        q = q.filter(Note.deleted_at.is_(None))
    return q.first()


def _note_out(note: Note) -> NoteOut:
    return NoteOut.model_validate(note)


def _conflict_response(note: Note) -> JSONResponse:
    return JSONResponse(
        {
            "code": "version_conflict",
            "message": "版本不一致",
            "note": _note_out(note).model_dump(mode="json"),
        },
        status_code=409,
    )


@router.get("", response_model=list[NoteListItem])
def list_notes(
    folder: str = "all",
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    q = db.query(Note).filter(Note.user_id == user.id, Note.deleted_at.is_(None))
    if folder == "unfiled":
        q = q.filter(Note.folder_id.is_(None))
    elif folder != "all":
        q = q.filter(Note.folder_id == folder)

    notes = (
        q.order_by(Note.updated_at.desc(), Note.id.desc())
        .offset(max(offset, 0))
        .limit(PAGE_SIZE)
        .all()
    )
    return [NoteListItem.model_validate(n) for n in notes]


@router.post("", status_code=201, response_model=NoteOut)
def create_note(
    body: NoteCreate,
    request: Request,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    folder_id = body.folder_id
    if folder_id is not None:
        if _get_owned_folder(db, user.id, folder_id) is None:
            return error_response(404, "not_found", "Folder not found")

    note = Note(
        user_id=user.id,
        folder_id=folder_id,
        title="",
        content="",
        excerpt="",
        version=1,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    cid = _client_id(request)
    publish_tree(user.id, cid)
    publish_note(user.id, note.id, note.version, cid)
    return _note_out(note)


@router.get("/{note_id}", response_model=NoteOut)
def get_note(
    note_id: str,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _get_owned_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    return _note_out(note)


@router.put("/{note_id}", response_model=NoteOut)
def update_note(
    note_id: str,
    body: NoteUpdate,
    request: Request,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    if len(body.content.encode("utf-8")) > CONTENT_MAX_BYTES:
        return error_response(413, "payload_too_large", "Content exceeds 5MB limit")

    note = _get_owned_note(db, user.id, note_id, include_deleted=True)
    if note is None:
        return error_response(404, "not_found", "Note not found")
    if note.deleted_at is not None or note.version != body.base_version:
        return _conflict_response(note)

    # Snapshot current content before overwriting (skip identical content).
    if note.title != body.title or note.content != body.content:
        snapshot_note(db, note)

    note.title = body.title
    note.content = body.content
    note.excerpt = make_excerpt(body.content)
    note.version = body.base_version + 1
    db.commit()
    db.refresh(note)
    publish_note(user.id, note.id, note.version, _client_id(request))
    return _note_out(note)


@router.patch("/{note_id}", response_model=NoteOut)
def move_note(
    note_id: str,
    body: NoteMove,
    request: Request,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _get_owned_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")

    folder_id = body.folder_id
    if folder_id is not None:
        if _get_owned_folder(db, user.id, folder_id) is None:
            return error_response(404, "not_found", "Folder not found")

    # Include updated_at=Note.updated_at so Column onupdate=func.now() does not fire.
    db.execute(
        update(Note)
        .where(Note.id == note.id, Note.user_id == user.id)
        .values(folder_id=folder_id, updated_at=Note.updated_at)
    )
    db.commit()
    db.refresh(note)
    publish_tree(user.id, _client_id(request))
    return _note_out(note)


@router.delete("/{note_id}", status_code=204)
def delete_note(
    note_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    note = _get_owned_note(db, user.id, note_id)
    if note is None:
        return error_response(404, "not_found", "Note not found")

    # Always soft-delete: the UI labels this as "move to trash".
    # Hard purge is only via DELETE /api/trash/{id} or empty trash.
    note.deleted_at = datetime.now(timezone.utc)
    db.commit()
    cid = _client_id(request)
    publish_tree(user.id, cid)
    publish_note(user.id, note_id, note.version, cid)
    return Response(status_code=204)
