import os
import subprocess
import sys
from pathlib import Path

from app.config import settings
from app.database import DATABASE_URL, normalize_database_url


def require_postgresql_url(name: str, value: str | None) -> str:
    if value is None or not value.strip():
        raise RuntimeError(f"{name} is required in production")
    normalized = normalize_database_url(value)
    if not normalized.startswith("postgresql+psycopg://"):
        raise RuntimeError(f"{name} must use PostgreSQL with the Psycopg 3 driver")
    return normalized


def main() -> None:
    if settings.environment.lower() != "production":
        raise RuntimeError("Production startup requires production configuration")
    runtime_database_url = require_postgresql_url(
        "DATABASE_URL",
        DATABASE_URL,
    )
    migration_database_url = require_postgresql_url(
        "MIGRATION_DATABASE_URL",
        os.getenv("MIGRATION_DATABASE_URL"),
    )

    port_value = os.getenv("PORT")
    if port_value is None:
        raise RuntimeError("PORT is required")
    try:
        port = int(port_value)
    except ValueError:
        raise RuntimeError("PORT must be an integer") from None
    if port <= 0 or port > 65535:
        raise RuntimeError("PORT is outside the valid range")

    backend_directory = Path(__file__).resolve().parents[1]
    migration_environment = os.environ.copy()
    migration_environment["MIGRATION_DATABASE_URL"] = migration_database_url
    subprocess.run(
        [
            sys.executable,
            "-m",
            "alembic",
            "-c",
            "alembic.ini",
            "upgrade",
            "head",
        ],
        cwd=backend_directory,
        env=migration_environment,
        check=True,
    )
    runtime_environment = os.environ.copy()
    runtime_environment["DATABASE_URL"] = runtime_database_url
    subprocess.run(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "main:app",
            "--host",
            "0.0.0.0",
            "--port",
            str(port),
            "--proxy-headers",
            "--forwarded-allow-ips",
            "*",
        ],
        cwd=backend_directory,
        env=runtime_environment,
        check=True,
    )


if __name__ == "__main__":
    main()
