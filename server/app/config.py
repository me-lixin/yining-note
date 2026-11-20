from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./data/app.db"
    data_dir: Path = Path("./data")
    upload_dir: Path = Path("./data/uploads")
    session_days: int = 30
    cookie_secure: bool = False
    cookie_name: str = "yn_session"
    # Dev default for Vite; production same-origin: set CORS_ORIGINS=[] (or leave blank)
    cors_origins: list[str] = ["http://localhost:5173"]

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: Any) -> Any:
        if value is None or value == "":
            return []
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
