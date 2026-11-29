import io
import re
import zipfile
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session as DbSession

from app.db import get_db
from app.deps import get_current_user
from app.models import Note, User

router = APIRouter(prefix="/api", tags=["export"])


def _safe_name(title: str, note_id: str) -> str:
    base = title.strip() or "untitled"
    base = re.sub(r'[\\/:*?"<>|]+', "_", base)[:80]
    return f"{base}-{note_id[:8]}.md"


@router.get("/export")
def export_all(
    user: User = Depends(get_current_user),
    db: DbSession = Depends(get_db),
):
    notes = (
        db.query(Note)
        .filter(Note.user_id == user.id, Note.deleted_at.is_(None))
        .order_by(Note.updated_at.desc())
        .all()
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for note in notes:
            body = note.content
            if note.title.strip():
                body = f"# {note.title.strip()}\n\n{note.content}"
            zf.writestr(_safe_name(note.title, note.id), body.encode("utf-8"))
    buf.seek(0)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="yining-notes-{stamp}.zip"'},
    )
