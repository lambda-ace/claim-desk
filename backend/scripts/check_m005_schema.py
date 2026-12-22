"""Read-only compatibility check for the pre-M006 M005 SQLite schema."""

from __future__ import annotations

import argparse
import sqlite3
from pathlib import Path

EXPECTED_COLUMNS = {
    "policyholder": [
        ("id", "INTEGER", 1),
        ("full_name", "VARCHAR(200)", 1),
        ("email", "VARCHAR(320)", 0),
        ("phone", "VARCHAR(30)", 0),
        ("created_at", "DATETIME", 1),
    ],
    "insurancepolicy": [
        ("id", "INTEGER", 1),
        ("policyholder_id", "INTEGER", 1),
        ("policy_number", "VARCHAR(64)", 1),
        ("policy_type", "VARCHAR(50)", 1),
        ("coverage_limit", "NUMERIC(12, 2)", 1),
        ("created_at", "DATETIME", 1),
    ],
    "claim": [
        ("id", "INTEGER", 1),
        ("policy_id", "INTEGER", 1),
        ("claim_number", "VARCHAR(64)", 1),
        ("incident_date", "DATE", 1),
        ("claimed_amount", "NUMERIC(12, 2)", 1),
        ("status", "VARCHAR(12)", 1),
        ("created_at", "DATETIME", 1),
        ("updated_at", "DATETIME", 1),
    ],
    "claimstatushistory": [
        ("id", "INTEGER", 1),
        ("claim_id", "INTEGER", 1),
        ("previous_status", "VARCHAR(12)", 0),
        ("new_status", "VARCHAR(12)", 1),
        ("changed_at", "DATETIME", 1),
    ],
}

EXPECTED_INDEXES = {
    "insurancepolicy": {
        "ix_insurancepolicy_policyholder_id",
        "ix_insurancepolicy_policy_number",
    },
    "claim": {"ix_claim_policy_id", "ix_claim_claim_number"},
    "claimstatushistory": {"ix_claimstatushistory_claim_id"},
}


def _schema_sql(connection: sqlite3.Connection, table: str) -> str:
    row = connection.execute(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?",
        (table,),
    ).fetchone()
    return row[0] if row else ""


def check_database(database: Path) -> list[str]:
    errors: list[str] = []
    if not database.is_file():
        return [f"Database file does not exist: {database}"]

    connection = sqlite3.connect(
        f"file:{database.as_posix()}?mode=ro",
        uri=True,
    )
    try:
        table_names = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            )
        }
        allowed = set(EXPECTED_COLUMNS) | {"alembic_version"}
        unexpected = table_names - allowed
        missing = set(EXPECTED_COLUMNS) - table_names
        if unexpected:
            errors.append(f"Unexpected tables: {sorted(unexpected)}")
        if missing:
            errors.append(f"Missing tables: {sorted(missing)}")

        for table, expected in EXPECTED_COLUMNS.items():
            if table not in table_names:
                continue
            actual = [
                (row[1], row[2].upper(), row[3])
                for row in connection.execute(f'PRAGMA table_info("{table}")')
            ]
            if actual != expected:
                errors.append(f"{table} columns do not match M005 baseline")

            indexes = {
                row[1] for row in connection.execute(f'PRAGMA index_list("{table}")')
            }
            if not EXPECTED_INDEXES.get(table, set()).issubset(indexes):
                errors.append(f"{table} indexes do not match M005 baseline")

        for table, constraint in (
            (
                "insurancepolicy",
                "ck_insurancepolicy_coverage_limit_positive",
            ),
            ("claim", "ck_claim_claimed_amount_positive"),
        ):
            if constraint not in _schema_sql(connection, table):
                errors.append(f"{table} is missing {constraint}")

        foreign_keys = {
            "insurancepolicy": ("policyholder_id", "policyholder", "id"),
            "claim": ("policy_id", "insurancepolicy", "id"),
            "claimstatushistory": ("claim_id", "claim", "id"),
        }
        for table, expected in foreign_keys.items():
            rows = connection.execute(f'PRAGMA foreign_key_list("{table}")').fetchall()
            actual = {(row[3], row[2], row[4]) for row in rows}
            if expected not in actual:
                errors.append(f"{table} foreign key does not match M005")

        if connection.execute("PRAGMA foreign_key_check").fetchall():
            errors.append("Existing foreign-key violations were found")
    finally:
        connection.close()

    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--database", type=Path, required=True)
    args = parser.parse_args()
    errors = check_database(args.database)
    if errors:
        for error in errors:
            print(f"ERROR: {error}")
        return 1
    print("M005 schema compatibility check passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
