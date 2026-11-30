from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, PlainSerializer

from app.timeutil import to_utc_iso

# SQLite stores naive UTC; serialize with Z so clients convert to local correctly.
UtcDateTime = Annotated[
    datetime,
    PlainSerializer(to_utc_iso, return_type=str, when_used="json"),
]


class LoginRequest(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    id: str
    username: str
    nickname: str

    model_config = {"from_attributes": True}


class ErrorBody(BaseModel):
    code: str
    message: str


class FolderCreate(BaseModel):
    name: str
    parent_id: str | None = None


class FolderUpdate(BaseModel):
    name: str | None = None
    parent_id: str | None = None


class FolderOut(BaseModel):
    id: str
    parent_id: str | None
    name: str
    note_count: int
    created_at: UtcDateTime
    updated_at: UtcDateTime

    model_config = {"from_attributes": True}


class NoteCreate(BaseModel):
    folder_id: str | None = None


class NoteUpdate(BaseModel):
    title: str
    content: str
    base_version: int


class NoteMove(BaseModel):
    folder_id: str | None = None


class NoteOut(BaseModel):
    id: str
    folder_id: str | None
    title: str
    content: str
    excerpt: str
    version: int
    created_at: UtcDateTime
    updated_at: UtcDateTime

    model_config = {"from_attributes": True}


class NoteListItem(BaseModel):
    id: str
    folder_id: str | None
    title: str
    excerpt: str
    version: int
    created_at: UtcDateTime
    updated_at: UtcDateTime

    model_config = {"from_attributes": True}


class TrashNoteOut(BaseModel):
    id: str
    folder_id: str | None
    title: str
    content: str
    excerpt: str
    version: int
    created_at: UtcDateTime
    updated_at: UtcDateTime
    deleted_at: UtcDateTime

    model_config = {"from_attributes": True}


class NoteVersionSummary(BaseModel):
    id: str
    title: str
    created_at: UtcDateTime

    model_config = {"from_attributes": True}


class NoteVersionOut(BaseModel):
    id: str
    note_id: str
    title: str
    content: str
    created_at: UtcDateTime

    model_config = {"from_attributes": True}
