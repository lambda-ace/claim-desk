"""Safely reconcile explicitly supplied legacy approved amounts."""

from __future__ import annotations

import argparse
import csv
import sqlite3
from decimal import Decimal, InvalidOperation
from pathlib import Path

MAX_DIGITS = 12
CENT = Decimal("0.01")


def _parse_amount(value: str) -> tuple[Decimal | None, str | None]:
    try:
        amount = Decimal(value)
    except InvalidOperation:
        return None, "approved_amount is not a valid decimal"
    if not amount.is_finite():
        return None, "approved_amount must be finite"
    if amount <= 0:
        return None, "approved_amount must be greater than zero"
    if amount.as_tuple().exponent < -2:
        return None, "approved_amount must have at most two decimal places"
    if len(amount.as_tuple().digits) > MAX_DIGITS:
        return None, "approved_amount exceeds database precision"
    return amount.quantize(CENT), None


def reconcile(
    database: Path,
    csv_path: Path,
    *,
    apply: bool,
) -> tuple[list[str], list[str]]:
    accepted: list[str] = []
    rejected: list[str] = []
    pending_claim_ids: set[int] = set()

    if apply:
        connection = sqlite3.connect(database)
    else:
        connection = sqlite3.connect(
            f"file:{database.as_posix()}?mode=ro",
            uri=True,
        )

    try:
        if apply:
            connection.execute("BEGIN IMMEDIATE")

        with csv_path.open(newline="", encoding="utf-8") as csv_file:
            reader = csv.DictReader(csv_file)
            if reader.fieldnames != ["claim_id", "approved_amount"]:
                raise ValueError("CSV header must be exactly claim_id,approved_amount")

            for row_number, row in enumerate(reader, start=2):
                claim_id_text = (row.get("claim_id") or "").strip()
                try:
                    claim_id = int(claim_id_text)
                    if claim_id <= 0:
                        raise ValueError
                except ValueError:
                    rejected.append(
                        f"row {row_number}: claim_id must be a positive integer"
                    )
                    continue

                amount, amount_error = _parse_amount(
                    (row.get("approved_amount") or "").strip()
                )
                if amount_error:
                    rejected.append(f"row {row_number}: {amount_error}")
                    continue
                assert amount is not None

                if claim_id in pending_claim_ids:
                    rejected.append(f"row {row_number}: duplicate claim_id {claim_id}")
                    continue

                claim = connection.execute(
                    "SELECT status,approved_amount,claimed_amount "
                    "FROM claim WHERE id=?",
                    (claim_id,),
                ).fetchone()
                if claim is None:
                    rejected.append(f"row {row_number}: claim {claim_id} not found")
                    continue

                status, existing_amount, claimed_amount = claim
                if status != "approved":
                    rejected.append(
                        f"row {row_number}: claim {claim_id} is not approved"
                    )
                    continue
                if existing_amount is not None:
                    rejected.append(
                        f"row {row_number}: claim {claim_id} already "
                        "has an approved amount"
                    )
                    continue
                if amount > Decimal(str(claimed_amount)):
                    rejected.append(
                        f"row {row_number}: approved amount exceeds claimed amount"
                    )
                    continue

                pending_claim_ids.add(claim_id)
                if apply:
                    cursor = connection.execute(
                        "UPDATE claim SET approved_amount=?,updated_at=CURRENT_TIMESTAMP "
                        "WHERE id=? AND status='approved' "
                        "AND approved_amount IS NULL "
                        "AND ? <= claimed_amount",
                        (str(amount), claim_id, str(amount)),
                    )
                    if cursor.rowcount != 1:
                        rejected.append(
                            f"row {row_number}: claim {claim_id} changed "
                            "during reconciliation"
                        )
                        pending_claim_ids.remove(claim_id)
                        continue
                accepted.append(
                    f"row {row_number}: claim {claim_id} approved_amount={amount}"
                )

        if apply:
            connection.commit()
    except Exception:
        if apply:
            connection.rollback()
        raise
    finally:
        connection.close()

    return accepted, rejected


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--database", type=Path, required=True)
    parser.add_argument("--csv", dest="csv_path", type=Path, required=True)
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Write accepted rows; dry-run is the default",
    )
    parser.add_argument(
        "--backup-confirmed",
        action="store_true",
        help="Confirm that the database has been backed up",
    )
    args = parser.parse_args()

    if args.apply and not args.backup_confirmed:
        parser.error("--apply requires --backup-confirmed")

    try:
        accepted, rejected = reconcile(
            args.database,
            args.csv_path,
            apply=args.apply,
        )
    except (OSError, sqlite3.Error, ValueError) as error:
        print(f"ERROR: {error}")
        return 1

    mode = "APPLIED" if args.apply else "DRY-RUN"
    print(f"{mode}: accepted")
    for line in accepted:
        print(f"  {line}")
    print(f"{mode}: rejected")
    for line in rejected:
        print(f"  {line}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
