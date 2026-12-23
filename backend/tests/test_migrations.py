import sqlite3
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from scripts.check_m005_schema import check_database

BACKEND_DIRECTORY = Path(__file__).resolve().parents[1]


def migration_config(database: Path) -> Config:
    config = Config(str(BACKEND_DIRECTORY / "alembic.ini"))
    config.set_main_option(
        "script_location",
        str(BACKEND_DIRECTORY / "alembic"),
    )
    config.set_main_option(
        "sqlalchemy.url",
        f"sqlite:///{database.as_posix()}",
    )
    return config


def test_fresh_database_migrates_to_m008(tmp_path: Path) -> None:
    database = tmp_path / "fresh.db"
    config = migration_config(database)
    command.upgrade(config, "head")

    connection = sqlite3.connect(database)
    try:
        tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            )
        }
        assert {
            "policyholder",
            "insurancepolicy",
            "claim",
            "claimstatushistory",
            "reimbursement",
            "user",
            "user_session",
            "alembic_version",
        }.issubset(tables)
        assert connection.execute(
            "SELECT version_num FROM alembic_version"
        ).fetchone() == ("m008_claim_status_enum",)
        assert connection.execute("PRAGMA foreign_key_check").fetchall() == []
    finally:
        connection.close()


def test_m008_downgrade_to_m007_and_upgrade(tmp_path: Path) -> None:
    database = tmp_path / "downgrade.db"
    config = migration_config(database)
    command.upgrade(config, "head")
    command.downgrade(config, "m007_auth")

    with sqlite3.connect(database) as connection:
        assert connection.execute(
            "SELECT version_num FROM alembic_version"
        ).fetchone() == ("m007_auth",)

    command.upgrade(config, "head")

    with sqlite3.connect(database) as connection:
        assert connection.execute(
            "SELECT version_num FROM alembic_version"
        ).fetchone() == ("m008_claim_status_enum",)


def test_migration_database_url_takes_precedence(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    migration_database = tmp_path / "migration.db"
    runtime_database = tmp_path / "runtime.db"
    migration_url = f"sqlite:///{migration_database.as_posix()}"
    runtime_url = f"sqlite:///{runtime_database.as_posix()}"
    monkeypatch.setenv("MIGRATION_DATABASE_URL", migration_url)
    monkeypatch.setenv("DATABASE_URL", runtime_url)

    config = migration_config(runtime_database)
    command.upgrade(config, "head")

    with sqlite3.connect(migration_database) as connection:
        assert connection.execute(
            "SELECT version_num FROM alembic_version"
        ).fetchone() == ("m008_claim_status_enum",)
    assert not runtime_database.exists()


def test_existing_m005_database_stamps_and_preserves_data(
    tmp_path: Path,
) -> None:
    database = tmp_path / "existing.db"
    config = migration_config(database)
    command.upgrade(config, "m005_baseline")

    connection = sqlite3.connect(database)
    connection.execute("PRAGMA foreign_keys=ON")
    connection.execute(
        "INSERT INTO policyholder "
        "(id,full_name,email,phone,created_at) "
        "VALUES (1,'Existing Holder',NULL,NULL,'2026-01-01 00:00:00')"
    )
    connection.execute(
        "INSERT INTO insurancepolicy "
        "(id,policyholder_id,policy_number,policy_type,"
        "coverage_limit,created_at) "
        "VALUES (1,1,'POL-EXISTING','home',100000,"
        "'2026-01-01 00:00:00')"
    )
    connection.execute(
        "INSERT INTO claim "
        "(id,policy_id,claim_number,incident_date,claimed_amount,"
        "status,created_at,updated_at) "
        "VALUES (1,1,'CLM-EXISTING','2026-01-02',1250,"
        "'approved','2026-01-02 00:00:00','2026-01-02 00:00:00')"
    )
    connection.execute(
        "INSERT INTO claimstatushistory "
        "(id,claim_id,previous_status,new_status,changed_at) "
        "VALUES (1,1,NULL,'submitted','2026-01-02 00:00:00')"
    )
    connection.commit()
    connection.execute("DELETE FROM alembic_version")
    connection.commit()
    connection.close()

    assert check_database(database) == []
    command.stamp(config, "m005_baseline")
    command.upgrade(config, "head")

    connection = sqlite3.connect(database)
    try:
        assert connection.execute(
            "SELECT full_name FROM policyholder WHERE id=1"
        ).fetchone() == ("Existing Holder",)
        assert connection.execute(
            "SELECT policy_number FROM insurancepolicy WHERE id=1"
        ).fetchone() == ("POL-EXISTING",)
        assert connection.execute(
            "SELECT claim_number,status,approved_amount FROM claim WHERE id=1"
        ).fetchone() == ("CLM-EXISTING", "approved", None)
        assert connection.execute(
            "SELECT new_status FROM claimstatushistory WHERE id=1"
        ).fetchone() == ("submitted",)
        assert connection.execute(
            "SELECT version_num FROM alembic_version"
        ).fetchone() == ("m008_claim_status_enum",)
        assert connection.execute("PRAGMA foreign_key_check").fetchall() == []
    finally:
        connection.close()


def test_existing_m006_database_upgrades_and_preserves_data(
    tmp_path: Path,
) -> None:
    database = tmp_path / "m006.db"
    config = migration_config(database)
    command.upgrade(config, "m006_reimbursement")

    connection = sqlite3.connect(database)
    connection.execute("PRAGMA foreign_keys=ON")
    connection.execute(
        "INSERT INTO policyholder "
        "(id,full_name,email,phone,created_at) "
        "VALUES (1,'M006 Holder',NULL,NULL,'2026-01-01 00:00:00')"
    )
    connection.execute(
        "INSERT INTO insurancepolicy "
        "(id,policyholder_id,policy_number,policy_type,"
        "coverage_limit,created_at) "
        "VALUES (1,1,'POL-M006','home',100000,"
        "'2026-01-01 00:00:00')"
    )
    connection.execute(
        "INSERT INTO claim "
        "(id,policy_id,claim_number,incident_date,claimed_amount,"
        "approved_amount,status,created_at,updated_at) "
        "VALUES (1,1,'CLM-M006','2026-01-02',1250,1000,"
        "'approved','2026-01-02 00:00:00','2026-01-02 00:00:00')"
    )
    connection.commit()
    connection.close()

    command.upgrade(config, "head")

    connection = sqlite3.connect(database)
    try:
        assert connection.execute(
            "SELECT policy_number FROM insurancepolicy WHERE id=1"
        ).fetchone() == ("POL-M006",)
        assert connection.execute(
            "SELECT claim_number,approved_amount FROM claim WHERE id=1"
        ).fetchone() == ("CLM-M006", 1000)
        assert connection.execute(
            "SELECT version_num FROM alembic_version"
        ).fetchone() == ("m008_claim_status_enum",)
        assert connection.execute("PRAGMA foreign_key_check").fetchall() == []
    finally:
        connection.close()
