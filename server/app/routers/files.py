import secrets
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session as DbSession

from app.config import Settings, get_settings
from app.db import get_db
from app.deps import error_response, get_current_user
from app.models import User

router = APIRouter(prefix="/api/files", tags=["files"])

MAX_BYTES = 10 * 1024 * 1024


def _sniff_image(data: bytes) -> str | None:
    """Return extension from magic bytes, or None if not an allowed image."""
    if len(data) < 12:
        return None
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:4] == b"\x89PNG":
        return "png"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


@router.post("")
async def upload_file(
    file: UploadFile = File(...),
    _user: User = Depends(get_current_user),
    _db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    data = await file.read()
    if len(data) > MAX_BYTES:
        return error_response(413, "payload_too_large", "File exceeds 10MB limit")

    ext = _sniff_image(data)
    if ext is None:
        return error_response(400, "invalid_file", "Only JPEG, PNG, GIF, and WebP are allowed")

    now = datetime.now(timezone.utc)
    year = f"{now.year:04d}"
    month = f"{now.month:02d}"
    name = secrets.token_hex(16)
    rel = Path(year) / month / f"{name}.{ext}"

    dest_dir = settings.upload_dir / year / month
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{name}.{ext}"
    dest.write_bytes(data)

    return {"url": f"/files/{rel.as_posix()}"}
