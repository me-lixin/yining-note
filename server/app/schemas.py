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
