import os

from app.config import Settings


def test_cors_origins_empty_string_means_same_origin(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "")
    assert Settings().cors_origins == []


def test_cors_origins_json_empty_array(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "[]")
    assert Settings().cors_origins == []


def test_cors_origins_unset_keeps_dev_default(monkeypatch):
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    # Avoid picking up a deploy/.env or local .env if present under cwd
    monkeypatch.chdir(os.path.dirname(__file__))
    assert Settings(_env_file=None).cors_origins == ["http://localhost:5173"]
