from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import func
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.deps import error_response, get_current_user
from app.models import Folder, Note, User
from app.schemas import FolderCreate, FolderOut, FolderUpdate
from app.services.events import publish_tree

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


def _descendant_ids(db: DbSession, user_id: str, root_id: str) -> list[str]:
    """All folder ids under root_id (exclusive), breadth-first."""
    by_parent: dict[str | None, list[str]] = {}
    for f in db.query(Folder).filter(Folder.user_id == user_id).all():
        by_parent.setdefault(f.parent_id, []).append(f.id)
    out: list[str] = []
    stack = list(by_parent.get(root_id, []))
    while stack:
        cid = stack.pop()
        out.append(cid)
        stack.extend(by_parent.get(cid, []))
    return out


def _allocate_name(
    db: DbSession,
    user_id: str,
    name: str,
    parent_id: str | None,
    exclude_id: str | None = None,
) -> str:
    """Return name or name (2), … unique under parent. Cap at 200 chars."""
    base = name[:200]
    if not _name_taken(db, user_id, base, parent_id, exclude_id=exclude_id):
        return base
    n = 2
    while True:
        suffix = f" ({n})"
        candidate = (base[: 200 - len(suffix)] + suffix) if len(base) + len(suffix) > 200 else base + suffix
        if not _name_taken(db, user_id, candidate, parent_id, exclude_id=exclude_id):
            return candidate
        n += 1


def _flatten_after_move(
    db: DbSession,
    user_id: str,
    folder: Folder,
    new_parent_id: str | None,
) -> None:
    """Enforce max depth 2 after moving `folder` to new_parent_id.

    - Under a level-1 parent: all descendants become siblings of `folder` under that parent.
    - Under root: descendants deeper than one level are re-parented onto `folder`.
    """
    desc_ids = _descendant_ids(db, user_id, folder.id)
    # Snapshot original parents before we mutate.
    original_parent = {
        f.id: f.parent_id
        for f in db.query(Folder).filter(Folder.user_id == user_id, Folder.id.in_(desc_ids)).all()
    } if desc_ids else {}

    folder.name = _allocate_name(db, user_id, folder.name, new_parent_id, exclude_id=folder.id)
    folder.parent_id = new_parent_id
    db.flush()

    if new_parent_id is not None:
        attach_to = new_parent_id
        for did in desc_ids:
            child = _get_owned_folder(db, user_id, did)
            if child is None:
                continue
            child.name = _allocate_name(db, user_id, child.name, attach_to, exclude_id=child.id)
            child.parent_id = attach_to
            db.flush()
    else:
        # Root: keep direct children; pull deeper nodes up onto folder.
        for did in desc_ids:
            child = _get_owned_folder(db, user_id, did)
            if child is None:
                continue
            if original_parent.get(did) == folder.id:
                continue
            child.name = _allocate_name(db, user_id, child.name, folder.id, exclude_id=child.id)
            child.parent_id = folder.id
            db.flush()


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
    request: Request,
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    parent_id = body.parent_id
    if parent_id is not None:
        parent = _get_owned_folder(db, user.id, parent_id)
        if parent is None:
            return error_response(404, "not_found", "Parent folder not found")
        # Max two levels: can only create under root-level folders.
        if parent.parent_id is not None:
            return error_response(409, "depth", "Cannot create folder deeper than two levels")

    if _name_taken(db, user.id, body.name, parent_id):
        return error_response(409, "duplicate_name", "Folder name already exists under this parent")

    folder = Folder(user_id=user.id, name=body.name, parent_id=parent_id)
    db.add(folder)
    db.commit()
    db.refresh(folder)
    publish_tree(user.id, request.headers.get("X-Client-Id"))
    return _folder_out(db, folder)


@router.patch("/{folder_id}", response_model=FolderOut)
def update_folder(
    folder_id: str,
    body: FolderUpdate,
    request: Request,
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

    moving = "parent_id" in body.model_fields_set and new_parent_id != folder.parent_id

    if new_parent_id is not None:
        parent = _get_owned_folder(db, user.id, new_parent_id)
        if parent is None:
            return error_response(404, "not_found", "Parent folder not found")
        if new_parent_id == folder.id or _is_descendant(db, user.id, folder.id, new_parent_id):
            return error_response(409, "cycle", "Cannot move folder under its descendant")
        # Move target must be root-level (level-1).
        if moving and parent.parent_id is not None:
            return error_response(409, "depth", "Can only move under root or a top-level folder")

    if moving:
        folder.name = new_name
        _flatten_after_move(db, user.id, folder, new_parent_id)
    else:
        if _name_taken(db, user.id, new_name, new_parent_id, exclude_id=folder.id):
            return error_response(409, "duplicate_name", "Folder name already exists under this parent")
        folder.name = new_name
        folder.parent_id = new_parent_id

    db.commit()
    db.refresh(folder)
    publish_tree(user.id, request.headers.get("X-Client-Id"))
    return _folder_out(db, folder)


@router.delete("/{folder_id}", status_code=204)
def delete_folder(
    folder_id: str,
    request: Request,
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
    publish_tree(user.id, request.headers.get("X-Client-Id"))
    return Response(status_code=204)
