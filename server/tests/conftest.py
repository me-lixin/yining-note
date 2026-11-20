import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import Settings, get_settings
from app.db import Base, get_db
from app.main import app, mount_upload_files
from app.models import User
from app.security import hash_password


@pytest.fixture()
def settings(tmp_path):
    db_path = tmp_path / "test.db"
    data_dir = tmp_path / "data"
    upload_dir = data_dir / "uploads"
    data_dir.mkdir()
    upload_dir.mkdir()
    return Settings(
        database_url=f"sqlite:///{db_path}",
        data_dir=data_dir,
        upload_dir=upload_dir,
        cookie_secure=False,
        cookie_name="yn_session",
        session_days=30,
        cors_origins=["http://localhost:5173"],
    )


@pytest.fixture()
def db_session(settings):
    engine = create_engine(
        settings.database_url,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def client(settings, db_session):
    def override_get_settings():
        return settings

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_settings] = override_get_settings
    app.dependency_overrides[get_db] = override_get_db
    mount_upload_files(settings.upload_dir)

    # Reset in-memory lockout between tests
    from app import security

    security._login_attempts.clear()

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
    mount_upload_files(get_settings().upload_dir)


@pytest.fixture()
def user(db_session):
    u = User(
        username="alice",
        password_hash=hash_password("secret123"),
        nickname="Alice",
    )
    db_session.add(u)
    db_session.commit()
    db_session.refresh(u)
    return u
