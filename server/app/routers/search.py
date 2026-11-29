from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.deps import get_current_user
from app.models import Note, User
from app.schemas import NoteListItem

router = APIRouter(prefix="/api", tags=["search"])


@router.get("/search", response_model=list[NoteListItem])
def search_notes(
    q: str = Query(""),
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    term = q.strip()
    if not term:
        return []
    like = f"%{term}%"
    notes = (
        db.query(Note)
        .filter(
            Note.user_id == user.id,
            Note.deleted_at.is_(None),
            or_(Note.title.ilike(like), Note.content.ilike(like)),
        )
        .order_by(Note.updated_at.desc())
        .limit(50)
        .all()
    )
    return [NoteListItem.model_validate(n) for n in notes]
