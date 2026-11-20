from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session as DbSession

from app.config import Settings, get_settings
from app.db import get_db
from app.deps import error_response, get_current_user
from app.models import Session as SessionModel
from app.models import User
from app.schemas import LoginRequest, UserOut
from app.security import (
    clear_login_failures,
    generate_token,
    hash_token,
    is_locked,
    record_login_failure,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", status_code=204)
def login(
    body: LoginRequest,
    response: Response,
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    if is_locked(body.username):
        return error_response(429, "locked", "Too many failed attempts; try again later")

    user = db.query(User).filter(User.username == body.username).first()
    if user is None or not verify_password(user.password_hash, body.password):
        record_login_failure(body.username)
        if is_locked(body.username):
            return error_response(429, "locked", "Too many failed attempts; try again later")
        return error_response(401, "invalid_credentials", "Invalid username or password")

    clear_login_failures(body.username)

    token = generate_token()
    now = datetime.now(timezone.utc)
    session = SessionModel(
        user_id=user.id,
        token_hash=hash_token(token),
        expires_at=now + timedelta(days=settings.session_days),
    )
    db.add(session)
    db.commit()

    response.set_cookie(
        key=settings.cookie_name,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=settings.session_days * 24 * 60 * 60,
        path="/",
    )


@router.post("/logout", status_code=204)
def logout(
    request: Request,
    response: Response,
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    token = request.cookies.get(settings.cookie_name)
    if token:
        token_hash = hash_token(token)
        session = db.query(SessionModel).filter(SessionModel.token_hash == token_hash).first()
        if session is not None:
            db.delete(session)
            db.commit()

    response.delete_cookie(
        key=settings.cookie_name,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user
