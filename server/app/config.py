from functools import lru_cache
from pathlib import Path
from typing import Annotated, Any

from pydantic import BeforeValidator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


def _parse_cors_origins(value: Any) -> Any:
    """Blank env (`CORS_ORIGINS=`) must become [] before JSON decode would fail."""
    if value is None or value == "":
        return []
    if isinstance(value, str):
        s = value.strip()
        if not s:
            return []
        import json

        return json.loads(s)
    return value


CorsOrigins = Annotated[list[str], NoDecode, BeforeValidator(_parse_cors_origins)]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./data/app.db"
    data_dir: Path = Path("./data")
    upload_dir: Path = Path("./data/uploads")
    session_days: int = 30
    cookie_secure: bool = False
    cookie_name: str = "yn_session"
    # Dev default for Vite; production same-origin: CORS_ORIGINS= or []
    cors_origins: CorsOrigins = ["http://localhost:5173"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
