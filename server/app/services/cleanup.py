from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session as DbSession

from app.models import Note, Session


def purge_expired_trash(db: DbSession, *, older_than_days: int = 30) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(days=older_than_days)
    notes = (
        db.query(Note)
        .filter(Note.deleted_at.is_not(None), Note.deleted_at < cutoff)
        .all()
    )
    for note in notes:
        db.delete(note)
    db.commit()
    return len(notes)


def purge_expired_sessions(db: DbSession) -> int:
    now = datetime.now(timezone.utc)
    sessions = db.query(Session).filter(Session.expires_at < now).all()
    for s in sessions:
        db.delete(s)
    db.commit()
    return len(sessions)
