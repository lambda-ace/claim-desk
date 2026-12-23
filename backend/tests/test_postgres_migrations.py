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
            assert version == ("m008_claim_status_enum",)

            enum_types = connection.exec_driver_sql(
                "SELECT typname FROM pg_type WHERE typname='claimstatus'"
            ).fetchall()
            assert enum_types == [("claimstatus",)]

            status_columns = connection.exec_driver_sql(
                "SELECT table_name,column_name,udt_name "
                "FROM information_schema.columns "
                "WHERE table_name IN ('claim','claimstatushistory') "
                "AND column_name IN ('status','previous_status','new_status') "
                "ORDER BY table_name,column_name"
            ).fetchall()
            assert status_columns == [
                ("claim", "status", "claimstatus"),
                ("claimstatushistory", "new_status", "claimstatus"),
                (
                    "claimstatushistory",
                    "previous_status",
                    "claimstatus",
                ),
            ]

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

        with engine.connect() as connection:
            transaction = connection.begin()
            try:
                holder_id = connection.exec_driver_sql(
                    "INSERT INTO policyholder "
                    "(full_name,email,created_at) "
                    "VALUES ('Enum Test','enum-test@example.test',now()) "
                    "RETURNING id"
                ).scalar_one()
                policy_id = connection.exec_driver_sql(
                    "INSERT INTO insurancepolicy "
                    "(policyholder_id,policy_number,policy_type,"
                    "coverage_limit,created_at) "
                    "VALUES (%s,'POL-ENUM-TEST','home',1000,now()) "
                    "RETURNING id",
                    (holder_id,),
                ).scalar_one()
                claim_id = connection.exec_driver_sql(
                    "INSERT INTO claim "
                    "(policy_id,claim_number,incident_date,claimed_amount,"
                    "status,created_at,updated_at) "
                    "VALUES (%s,'CLM-ENUM-TEST','2026-01-01',1000,"
                    "'submitted',now(),now()) RETURNING id",
                    (policy_id,),
                ).scalar_one()
                connection.exec_driver_sql(
                    "INSERT INTO claimstatushistory "
                    "(claim_id,previous_status,new_status,changed_at) "
                    "VALUES (%s,NULL,'submitted'::claimstatus,now())",
                    (claim_id,),
                )
                connection.exec_driver_sql(
                    "INSERT INTO claimstatushistory "
                    "(claim_id,previous_status,new_status,changed_at) "
                    "VALUES (%s,'submitted'::claimstatus,"
                    "'under_review'::claimstatus,now())",
                    (claim_id,),
                )
                history = connection.exec_driver_sql(
                    "SELECT previous_status::text,new_status::text "
                    "FROM claimstatushistory "
                    "WHERE claim_id=%s ORDER BY id",
                    (claim_id,),
                ).fetchall()
                assert history == [
                    (None, "submitted"),
                    ("submitted", "under_review"),
                ]
            finally:
                transaction.rollback()

        command.downgrade(config, "m007_auth")
        with engine.connect() as connection:
            enum_types = connection.exec_driver_sql(
                "SELECT typname FROM pg_type WHERE typname='claimstatus'"
            ).fetchall()
            assert enum_types == []
            status_columns = connection.exec_driver_sql(
                "SELECT table_name,column_name,udt_name "
                "FROM information_schema.columns "
                "WHERE table_name IN ('claim','claimstatushistory') "
                "AND column_name IN ('status','previous_status','new_status') "
                "ORDER BY table_name,column_name"
            ).fetchall()
            assert [row[2] for row in status_columns] == [
                "varchar",
                "varchar",
                "varchar",
            ]

        command.upgrade(config, "head")
    finally:
        engine.dispose()
