import os
import subprocess
import sys
from pathlib import Path

from app.config import settings
from app.database import DATABASE_URL


def main() -> None:
    if settings.environment.lower() != "production":
        raise RuntimeError("Production startup requires production configuration")
    if not DATABASE_URL.startswith("postgresql+psycopg://"):
        raise RuntimeError("Production startup requires a PostgreSQL DATABASE_URL")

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
        check=True,
    )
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
        check=True,
    )


if __name__ == "__main__":
    main()
