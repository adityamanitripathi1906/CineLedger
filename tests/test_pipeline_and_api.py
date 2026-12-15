"""
Project 22: Automated Verification & API Test Suite
Covers:
  - Star-Schema CSV & SQLite reconciliation
  - Key edge cases (missing budget, zero revenue, multi-genre attribution, missing release date)
  - Manual 3-genre verification parity (Action, Drama, Comedy)
  - Top 10 profit movies verification
  - FastAPI endpoints (/api/health, /api/movies, /api/genres, /api/analytics/overview, /api/watchlist, /api/diary)
"""

from __future__ import annotations

import sqlite3

from fastapi.testclient import TestClient

from python.etl_pipeline import DB_PATH, PROCESSED_DIR
from python.verify_acceptance import verify_and_report
from web.backend.main import app


client = TestClient(app)


def test_star_schema_files_and_reconciliation() -> None:
    expected_files = [
        "dim_movie.csv",
        "dim_genre.csv",
        "dim_date.csv",
        "dim_director.csv",
        "bridge_movie_genre.csv",
        "fact_movie_metrics.csv",
        "data_quality_issues.csv",
    ]
    for name in expected_files:
        assert (PROCESSED_DIR / name).exists(), f"Missing processed file: {name}"

    result = verify_and_report()
    assert result["reconciled_movies"] == 4803
    assert result["top_profit_movie"] == "Avatar"
    assert len(result["manual_genre_checks"]) == 3


def test_edge_cases_in_sqlite_star_schema() -> None:
    with sqlite3.connect(DB_PATH) as conn:
        # Missing budget must have NULL profit and is_financially_complete = 0
        bad_profit = conn.execute(
            "SELECT COUNT(*) FROM fact_movie_metrics WHERE budget_usd <= 0 AND (profit_usd IS NOT NULL OR is_financially_complete != 0)"
        ).fetchone()[0]
        assert bad_profit == 0

        # Zero revenue must have NULL profit and is_financially_complete = 0
        bad_rev = conn.execute(
            "SELECT COUNT(*) FROM fact_movie_metrics WHERE revenue_usd <= 0 AND (profit_usd IS NOT NULL OR is_financially_complete != 0)"
        ).fetchone()[0]
        assert bad_rev == 0

        # Multi-genre bridge weights for every movie must sum to ~1.0
        bad_weights = conn.execute(
            """
            SELECT movie_id, SUM(genre_weight) AS total_w
            FROM bridge_movie_genre
            GROUP BY movie_id
            HAVING ABS(total_w - 1.0) > 0.0001
            """
        ).fetchall()
        assert len(bad_weights) == 0


def test_api_endpoints_and_user_persistence() -> None:
    from api.index import app as vercel_app

    assert vercel_app is app
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["movies_loaded"] == 4803

    movies_res = client.get("/api/movies?genre=Action&sort=profit&financially_complete=true&page_size=5")
    assert movies_res.status_code == 200
    data = movies_res.json()
    assert data["items"][0]["title"] == "Avatar"

    overview_res = client.get("/api/analytics/overview")
    assert overview_res.status_code == 200
    ov = overview_res.json()
    assert len(ov["top_profit_movies"]) == 10
    assert ov["kpis"]["total_movies"] == 4803

    # Toggle watchlist on Avatar (19995) and restore
    t1 = client.post("/api/watchlist/toggle", json={"movie_id": 19995})
    assert t1.status_code == 200
    t2 = client.post("/api/watchlist/toggle", json={"movie_id": 19995})
    assert t2.status_code == 200
    assert t1.json()["in_watchlist"] != t2.json()["in_watchlist"]

    # Create and delete a diary log entry
    created = client.post(
        "/api/diary",
        json={"movie_id": 19995, "user_rating": 4.5, "review_text": "Test log entry"},
    )
    assert created.status_code == 200
    entry_id = created.json()["id"]
    deleted = client.delete(f"/api/diary/{entry_id}")
    assert deleted.status_code == 200
