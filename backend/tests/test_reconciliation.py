import sqlite3
from decimal import Decimal
from pathlib import Path

from scripts.reconcile_legacy_approvals import reconcile


def create_database(database: Path) -> None:
    connection = sqlite3.connect(database)
    connection.executescript(
        """
        CREATE TABLE claim (
          id INTEGER PRIMARY KEY,
          claimed_amount NUMERIC(12,2) NOT NULL,
          approved_amount NUMERIC(12,2),
          status VARCHAR(12) NOT NULL,
          updated_at DATETIME NOT NULL
        );
        INSERT INTO claim VALUES(1,1250,NULL,'approved','2026-01-01');
        INSERT INTO claim VALUES(2,1250,500,'approved','2026-01-01');
        INSERT INTO claim VALUES(3,1250,NULL,'closed','2026-01-01');
        """
    )
    connection.commit()
    connection.close()


def test_reconciliation_dry_run_and_apply(
    tmp_path: Path,
) -> None:
    database = tmp_path / "claim_desk.db"
    csv_path = tmp_path / "approvals.csv"
    create_database(database)
    csv_path.write_text(
        "claim_id,approved_amount\n1,1000.00\n2,500.00\n3,500.00\n4,500.00\n1,0\n",
        encoding="utf-8",
    )

    accepted, rejected = reconcile(
        database,
        csv_path,
        apply=False,
    )
    assert len(accepted) == 1
    assert len(rejected) == 4
    connection = sqlite3.connect(database)
    assert connection.execute(
        "SELECT approved_amount FROM claim WHERE id=1"
    ).fetchone() == (None,)
    connection.close()

    accepted, rejected = reconcile(
        database,
        csv_path,
        apply=True,
    )
    assert len(accepted) == 1
    assert len(rejected) == 4
    connection = sqlite3.connect(database)
    value = connection.execute(
        "SELECT approved_amount FROM claim WHERE id=1"
    ).fetchone()
    assert Decimal(str(value[0])) == Decimal("1000.00")
    connection.close()
