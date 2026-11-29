from sqlalchemy.orm import Session as DbSession

from app.models import Note, NoteVersion


def snapshot_note(db: DbSession, note: Note) -> NoteVersion:
    """Store current title/content as a historical version."""
    ver = NoteVersion(note_id=note.id, title=note.title, content=note.content)
    db.add(ver)
    return ver
