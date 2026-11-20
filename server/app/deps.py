from datetime import datetime, timezone

from fastapi import Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session as DbSession

from app.config import Settings, get_settings
from app.db import get_db
from app.models import Session as SessionModel
from app.models import User
from app.security import hash_token


class AuthError(Exception):
    def __init__(self, status_code: int, code: str, message: str):
        self.status_code = status_code
        self.code = code
        self.message = message


def error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"code": code, "message": message}, status_code=status_code)


def _extract_token(request: Request, settings: Settings) -> str | None:
    auth = request.headers.get("Authorization")
    if auth and auth.lower().startswith("bearer "):
        token = auth[7:].strip()
        if token:
            return token
    return request.cookies.get(settings.cookie_name)


def get_current_user(
    request: Request,
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    token = _extract_token(request, settings)
    if not token:
        raise AuthError(401, "unauthorized", "Not authenticated")

    token_hash = hash_token(token)
    session = db.query(SessionModel).filter(SessionModel.token_hash == token_hash).first()
    if session is None:
        raise AuthError(401, "unauthorized", "Not authenticated")

    expires_at = session.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise AuthError(401, "unauthorized", "Session expired")

    user = db.get(User, session.user_id)
    if user is None:
        raise AuthError(401, "unauthorized", "Not authenticated")
    return user
