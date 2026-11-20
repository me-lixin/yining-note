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
