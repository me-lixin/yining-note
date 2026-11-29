import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.routing import Mount

from app.config import get_settings
from app.db import SessionLocal
from app.deps import AuthError, error_response
from app.routers import auth, events, export, files, folders, notes, search, share, trash, versions
from app.services.cleanup import purge_expired_sessions, purge_expired_trash


async def _hourly_cleanup() -> None:
    while True:
        await asyncio.sleep(3600)
        db = SessionLocal()
        try:
            purge_expired_trash(db)
            purge_expired_sessions(db)
        finally:
            db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    task = asyncio.create_task(_hourly_cleanup())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(title="yining-note", lifespan=lifespan)
settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(folders.router)
app.include_router(notes.router)
app.include_router(files.router)
app.include_router(trash.router)
app.include_router(versions.router)
app.include_router(search.router)
app.include_router(export.router)
app.include_router(events.router)
app.include_router(share.router)


def mount_upload_files(directory: Path | str) -> None:
    """(Re)mount /files from the given upload directory (current settings)."""
    path = Path(directory)
    path.mkdir(parents=True, exist_ok=True)
    app.router.routes = [
        route
        for route in app.router.routes
        if not (isinstance(route, Mount) and route.path == "/files")
    ]
    app.mount("/files", StaticFiles(directory=str(path)), name="files")


mount_upload_files(settings.upload_dir)


@app.exception_handler(AuthError)
async def auth_error_handler(_request: Request, exc: AuthError):
    return error_response(exc.status_code, exc.code, exc.message)


@app.get("/api/health")
def health() -> dict[str, bool]:
    return {"ok": True}
