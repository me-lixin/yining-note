from fastapi import APIRouter, Depends, Response
from sqlalchemy import func
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.deps import error_response, get_current_user
from app.models import Folder, Note, User
from app.schemas import FolderCreate, FolderOut, FolderUpdate

router = APIRouter(prefix="/api/folders", tags=["folders"])


def _get_owned_folder(db: DbSession, user_id: str, folder_id: str) -> Folder | None:
    return (
        db.query(Folder)
        .filter(Folder.id == folder_id, Folder.user_id == user_id)
        .first()
    )


def _name_taken(
    db: DbSession,
    user_id: str,
    name: str,
    parent_id: str | None,
    exclude_id: str | None = None,
) -> bool:
    q = db.query(Folder).filter(Folder.user_id == user_id, Folder.name == name)
    if parent_id is None:
        q = q.filter(Folder.parent_id.is_(None))
    else:
        q = q.filter(Folder.parent_id == parent_id)
    if exclude_id is not None:
        q = q.filter(Folder.id != exclude_id)
    return q.first() is not None


def _is_descendant(db: DbSession, user_id: str, ancestor_id: str, candidate_id: str) -> bool:
    """True if candidate_id is ancestor_id or lies under it."""
    current: str | None = candidate_id
    seen: set[str] = set()
    while current is not None:
        if current == ancestor_id:
            return True
        if current in seen:
            break
        seen.add(current)
        folder = _get_owned_folder(db, user_id, current)
        if folder is None:
            break
        current = folder.parent_id
    return False


def _note_count(db: DbSession, folder_id: str) -> int:
    return (
        db.query(func.count(Note.id))
        .filter(Note.folder_id == folder_id, Note.deleted_at.is_(None))
        .scalar()
        or 0
    )


def _folder_out(db: DbSession, folder: Folder) -> FolderOut:
    return FolderOut(
        id=folder.id,
        parent_id=folder.parent_id,
        name=folder.name,
        note_count=_note_count(db, folder.id),
        created_at=folder.created_at,
        updated_at=folder.updated_at,
    )


@router.get("", response_model=list[FolderOut])
def list_folders(
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    folders = db.query(Folder).filter(Folder.user_id == user.id).order_by(Folder.created_at).all()
    return [_folder_out(db, f) for f in folders]


@router.post("", status_code=201, response_model=FolderOut)
def create_folder(
    body: FolderCreate,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    parent_id = body.parent_id
    if parent_id is not None:
        if _get_owned_folder(db, user.id, parent_id) is None:
            return error_response(404, "not_found", "Parent folder not found")

    if _name_taken(db, user.id, body.name, parent_id):
        return error_response(409, "duplicate_name", "Folder name already exists under this parent")

    folder = Folder(user_id=user.id, name=body.name, parent_id=parent_id)
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return _folder_out(db, folder)


@router.patch("/{folder_id}", response_model=FolderOut)
def update_folder(
    folder_id: str,
    body: FolderUpdate,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    folder = _get_owned_folder(db, user.id, folder_id)
    if folder is None:
        return error_response(404, "not_found", "Folder not found")

    new_name = body.name if body.name is not None else folder.name
    # parent_id: distinguish omitted vs explicit null via model_fields_set
    if "parent_id" in body.model_fields_set:
        new_parent_id = body.parent_id
    else:
        new_parent_id = folder.parent_id

    if new_parent_id is not None:
        if _get_owned_folder(db, user.id, new_parent_id) is None:
            return error_response(404, "not_found", "Parent folder not found")
        if new_parent_id == folder.id or _is_descendant(db, user.id, folder.id, new_parent_id):
            return error_response(409, "cycle", "Cannot move folder under its descendant")

    if _name_taken(db, user.id, new_name, new_parent_id, exclude_id=folder.id):
        return error_response(409, "duplicate_name", "Folder name already exists under this parent")

    folder.name = new_name
    folder.parent_id = new_parent_id
    db.commit()
    db.refresh(folder)
    return _folder_out(db, folder)


@router.delete("/{folder_id}", status_code=204)
def delete_folder(
    folder_id: str,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    folder = _get_owned_folder(db, user.id, folder_id)
    if folder is None:
        return error_response(404, "not_found", "Folder not found")

    has_child = (
        db.query(Folder.id).filter(Folder.parent_id == folder.id, Folder.user_id == user.id).first()
        is not None
    )
    if has_child:
        return error_response(409, "not_empty", "Folder has child folders")

    if _note_count(db, folder.id) > 0:
        return error_response(409, "not_empty", "Folder has notes")

    db.delete(folder)
    db.commit()
    return Response(status_code=204)
