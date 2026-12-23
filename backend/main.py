from collections.abc import AsyncGenerator, Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory
from app.api import (
    auth_router,
    claims_router,
    policies_router,
    policyholders_router,
    reimbursements_router,
    users_router,
)
from app.config import settings
from app.database import engine
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, Response
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import Session


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None, None]:
    yield


app = FastAPI(
    title="ClaimDesk API",
    description="Insurance Claims Management System",
    version="0.1.0",
    lifespan=lifespan,
)

# Allow the local React development server to access this API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.trusted_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Accept", "Content-Type", "X-CSRF-Token"],
)
if settings.environment.lower() == "production":
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=list(settings.trusted_hosts),
    )


@app.middleware("http")
async def add_security_headers(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "img-src 'self' data:; "
        "style-src 'self' 'unsafe-inline'; "
        "script-src 'self'; "
        "font-src 'self'; "
        "connect-src 'self'; "
        "base-uri 'self'; "
        "frame-ancestors 'none'; "
        "form-action 'self'"
    )
    return response


app.include_router(policyholders_router)
app.include_router(reimbursements_router)
app.include_router(policies_router)
app.include_router(claims_router)
app.include_router(auth_router)
app.include_router(users_router)


@app.get("/health", tags=["System"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/ready", tags=["System"])
def readiness_check() -> dict[str, str]:
    try:
        backend_directory = Path(__file__).resolve().parent
        config = Config(str(backend_directory / "alembic.ini"))
        config.set_main_option(
            "script_location",
            str(backend_directory / "alembic"),
        )
        application_head = ScriptDirectory.from_config(config).get_current_head()
        with Session(engine) as session:
            session.exec(text("SELECT 1")).one()
            database_head = session.exec(
                text("SELECT version_num FROM alembic_version")
            ).one()[0]
        if database_head != application_head:
            raise HTTPException(
                status_code=503,
                detail={
                    "code": "SCHEMA_NOT_READY",
                    "message": "Database schema is not ready",
                },
            )
    except HTTPException:
        raise
    except (SQLAlchemyError, RuntimeError):
        raise HTTPException(
            status_code=503,
            detail={
                "code": "NOT_READY",
                "message": "Service is not ready",
            },
        ) from None
    return {"status": "ready"}


STATIC_DIRECTORY = Path(__file__).resolve().parent / "static"


if STATIC_DIRECTORY.is_dir():

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_frontend(full_path: str) -> FileResponse:
        if (
            full_path.startswith(("api/v1", "docs"))
            or full_path == "openapi.json"
            or full_path in {"health", "ready"}
        ):
            raise HTTPException(status_code=404, detail="Not found")

        static_root = STATIC_DIRECTORY.resolve()
        candidate = (STATIC_DIRECTORY / full_path).resolve()
        if candidate.is_file() and candidate.is_relative_to(static_root):
            return FileResponse(candidate)
        return FileResponse(static_root / "index.html")
