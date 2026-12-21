from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from app.api import claims_router, policies_router, policyholders_router
from app.database import create_db_and_tables, engine
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator[None, None]:
    create_db_and_tables(engine)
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
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(policyholders_router)
app.include_router(policies_router)
app.include_router(claims_router)


@app.get("/health", tags=["System"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}
