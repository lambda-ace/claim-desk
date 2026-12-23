from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from app.api import (
    auth_router,
    claims_router,
    policies_router,
    policyholders_router,
    reimbursements_router,
    users_router,
)
from app.config import settings
from app.database import engine  # noqa: F401
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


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

app.include_router(policyholders_router)
app.include_router(reimbursements_router)
app.include_router(policies_router)
app.include_router(claims_router)
app.include_router(auth_router)
app.include_router(users_router)


@app.get("/health", tags=["System"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}
