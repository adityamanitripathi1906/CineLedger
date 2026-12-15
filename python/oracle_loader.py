"""
Oracle Database Batch Loader for Project 22 Star Schema.

Reads star-schema CSVs from data/processed/ and batch-loads them into Oracle Database
using the official `oracledb` driver (thin mode by default, no Instant Client required).

Usage:
    set ORACLE_USER=movie_bi
    set ORACLE_PASSWORD=your_password
    set ORACLE_DSN=localhost:1521/XEPDB1
    python python/oracle_loader.py
"""

from __future__ import annotations

import csv
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = BASE_DIR / "data" / "processed"


def load_csv_rows(filename: str) -> tuple[list[str], list[tuple]]:
    path = PROCESSED_DIR / filename
    with path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.reader(handle)
        headers = next(reader)
        rows = [tuple(None if cell == "" else cell for cell in row) for row in reader]
    return headers, rows


def main() -> None:
    try:
        import oracledb  # type: ignore
    except ImportError as exc:
        raise SystemExit(
            "The `oracledb` package is required for live Oracle DB loading. "
            "Install it with: pip install oracledb"
        ) from exc

    user = os.environ.get("ORACLE_USER")
    password = os.environ.get("ORACLE_PASSWORD")
    dsn = os.environ.get("ORACLE_DSN", "localhost:1521/XEPDB1")
    if not user or not password:
        raise SystemExit("Set ORACLE_USER and ORACLE_PASSWORD environment variables before running.")

    load_order = [
        ("DIM_GENRE", "dim_genre.csv"),
        ("DIM_DIRECTOR", "dim_director.csv"),
        ("DIM_DATE", "dim_date.csv"),
        ("DIM_MOVIE", "dim_movie.csv"),
        ("FACT_MOVIE_METRICS", "fact_movie_metrics.csv"),
        ("BRIDGE_MOVIE_GENRE", "bridge_movie_genre.csv"),
        ("DATA_QUALITY_LOG", "data_quality_issues.csv"),
    ]

    with oracledb.connect(user=user, password=password, dsn=dsn) as conn:
        with conn.cursor() as cur:
            for table_name, csv_name in reversed(load_order):
                cur.execute(f"DELETE FROM {table_name}")

            for table_name, csv_name in load_order:
                headers, rows = load_csv_rows(csv_name)
                cols = ", ".join(headers)
                placeholders = ", ".join(f":{i + 1}" for i in range(len(headers)))
                sql = f"INSERT INTO {table_name} ({cols}) VALUES ({placeholders})"
                cur.executemany(sql, rows, batcherrors=False)
                print(f"Loaded {len(rows):,} rows into {table_name}")

        conn.commit()
    print("Oracle Star Schema load complete.")


if __name__ == "__main__":
    main()
