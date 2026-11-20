from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.deps import AuthError, error_response
from app.routers import auth, files, folders, notes

app = FastAPI(title="yining-note")
settings = get_settings()
settings.upload_dir.mkdir(parents=True, exist_ok=True)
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
app.mount("/files", StaticFiles(directory=str(settings.upload_dir)), name="files")


@app.exception_handler(AuthError)
async def auth_error_handler(_request: Request, exc: AuthError):
    return error_response(exc.status_code, exc.code, exc.message)


@app.get("/api/health")
def health() -> dict[str, bool]:
    return {"ok": True}
