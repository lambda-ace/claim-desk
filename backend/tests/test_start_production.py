import os
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
import scripts
from scripts import start_production


def test_dockerfile_runs_startup_as_module() -> None:
    dockerfile = Path(__file__).resolve().parents[2] / "Dockerfile"

    assert 'CMD ["python", "-m", "scripts.start_production"]' in dockerfile.read_text(
        encoding="utf-8"
    )
    assert Path(scripts.__file__).name == "__init__.py"


def test_startup_module_imports_from_backend_directory() -> None:
    backend_directory = Path(__file__).resolve().parents[1]
    environment = os.environ.copy()
    environment.update(
        {
            "CLAIM_DESK_ENVIRONMENT": "production",
            "CLAIM_DESK_TRUSTED_ORIGINS": "https://claimdesk.example.test",
            "CLAIM_DESK_COOKIE_NAME": "__Host-claim_desk_session",
            "CLAIM_DESK_COOKIE_SECURE": "true",
            "DATABASE_URL": "sqlite:///claim_desk.db",
            "PORT": "8000",
        }
    )
    environment.pop("MIGRATION_DATABASE_URL", None)

    completed = subprocess.run(
        [sys.executable, "-m", "scripts.start_production"],
        cwd=backend_directory,
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )

    assert completed.returncode == 1
    assert "DATABASE_URL must be a PostgreSQL URL in production" in completed.stderr


def test_missing_migration_database_url_prevents_startup(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        start_production,
        "settings",
        SimpleNamespace(environment="production"),
    )
    monkeypatch.setattr(
        start_production,
        "DATABASE_URL",
        "postgresql+psycopg://runtime-user:runtime-secret@pooler.example.test/"
        "claimdesk",
    )
    monkeypatch.delenv("MIGRATION_DATABASE_URL", raising=False)
    monkeypatch.setenv("PORT", "8000")

    with pytest.raises(
        RuntimeError,
        match="MIGRATION_DATABASE_URL is required",
    ):
        start_production.main()


def test_startup_passes_database_urls_only_through_environment(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    runtime_url = (
        "postgresql+psycopg://runtime-user:runtime-secret@pooler.example.test/claimdesk"
    )
    migration_url = (
        "postgresql+psycopg://migration-user:migration-secret@"
        "direct.example.test/claimdesk"
    )
    calls: list[tuple[list[str], dict[str, str]]] = []

    def fake_run(
        arguments: list[str],
        *,
        cwd: object,
        env: dict[str, str],
        check: bool,
    ) -> None:
        assert cwd is not None
        assert check is True
        calls.append((arguments, env))

    monkeypatch.setattr(
        start_production,
        "settings",
        SimpleNamespace(environment="production"),
    )
    monkeypatch.setattr(start_production, "DATABASE_URL", runtime_url)
    monkeypatch.setenv("MIGRATION_DATABASE_URL", migration_url)
    monkeypatch.setenv("PORT", "8000")
    monkeypatch.setattr(start_production.subprocess, "run", fake_run)

    start_production.main()

    assert len(calls) == 2
    migration_arguments, migration_environment = calls[0]
    runtime_arguments, runtime_environment = calls[1]
    assert runtime_url not in migration_arguments
    assert migration_url not in migration_arguments
    assert runtime_url not in runtime_arguments
    assert migration_url not in runtime_arguments
    assert migration_environment["MIGRATION_DATABASE_URL"] == migration_url
    assert runtime_environment["DATABASE_URL"] == runtime_url
    assert "runtime-secret" not in os.linesep.join(migration_arguments)
    assert "migration-secret" not in os.linesep.join(runtime_arguments)
    captured = capsys.readouterr()
    assert captured.out == ""
    assert captured.err == ""
