from datetime import datetime

from pydantic import BaseModel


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
    created_at: datetime
    updated_at: datetime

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
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class NoteListItem(BaseModel):
    id: str
    folder_id: str | None
    title: str
    excerpt: str
    version: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TrashNoteOut(BaseModel):
    id: str
    folder_id: str | None
    title: str
    content: str
    excerpt: str
    version: int
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime

    model_config = {"from_attributes": True}


class NoteVersionSummary(BaseModel):
    id: str
    title: str
    created_at: datetime

    model_config = {"from_attributes": True}


class NoteVersionOut(BaseModel):
    id: str
    note_id: str
    title: str
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}
