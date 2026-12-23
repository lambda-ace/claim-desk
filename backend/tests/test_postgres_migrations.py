import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy.exc import IntegrityError
from sqlmodel import create_engine

BACKEND_DIRECTORY = Path(__file__).resolve().parents[1]
POSTGRES_URL = os.getenv("CLAIM_DESK_TEST_POSTGRES_URL")


def migration_config() -> Config:
    assert POSTGRES_URL is not None
    config = Config(str(BACKEND_DIRECTORY / "alembic.ini"))
    config.set_main_option(
        "script_location",
        str(BACKEND_DIRECTORY / "alembic"),
    )
    config.set_main_option("sqlalchemy.url", POSTGRES_URL)
    return config


@pytest.mark.skipif(
    POSTGRES_URL is None,
    reason="PostgreSQL integration URL is not configured",
)
def test_fresh_postgres_migration_and_constraints() -> None:
    assert POSTGRES_URL is not None
    config = migration_config()
    command.upgrade(config, "head")
    engine = create_engine(POSTGRES_URL)
    try:
        with engine.connect() as connection:
            version = connection.exec_driver_sql(
                "SELECT version_num FROM alembic_version"
            ).fetchone()
            assert version == ("m007_auth",)

        with pytest.raises(IntegrityError), engine.begin() as connection:
            connection.exec_driver_sql(
                "INSERT INTO policyholder "
                "(id,full_name,email,phone,created_at) "
                "VALUES (1,'Test Holder',NULL,NULL,now())"
            )
            connection.exec_driver_sql(
                "INSERT INTO insurancepolicy "
                "(id,policyholder_id,policy_number,policy_type,"
                "coverage_limit,created_at) "
                "VALUES (1,1,'POL-TEST','home',1000,now())"
            )
            connection.exec_driver_sql(
                "INSERT INTO claim "
                "(policy_id,claim_number,incident_date,claimed_amount,"
                "status,created_at,updated_at) "
                "VALUES (1,'CLM-INVALID','2026-01-01',0,"
                "'submitted',now(),now())"
            )

        with pytest.raises(IntegrityError), engine.begin() as connection:
            connection.exec_driver_sql(
                'INSERT INTO "user" '
                "(email,full_name,password_hash,role,is_active,"
                "must_change_password,created_at,updated_at) "
                "VALUES ('bad@example.test','Bad','hash','invalid',"
                "true,false,now(),now())"
            )
    finally:
        engine.dispose()
