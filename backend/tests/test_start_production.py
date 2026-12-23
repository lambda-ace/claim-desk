import os
from types import SimpleNamespace

import pytest
from scripts import start_production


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
