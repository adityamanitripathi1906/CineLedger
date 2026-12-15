"""
Project 22: FastAPI Backend for CineLedger (Movie Streaming & Box-Office Analytics)

Serves:
  - /api/health
  - /api/movies (paginated, searchable, filterable catalog with genres)
  - /api/movies/{movie_id} (full movie details, credits, financial ledger, user diary entries)
  - /api/genres (all genres with movie count, weighted rating, attributed revenue)
  - /api/analytics/overview (KPIs, decade trends, yearly trends, budget tiers, top 10 profit, top directors, DQ audit)
  - /api/watchlist (GET, POST, DELETE)
  - /api/diary (GET, POST, DELETE)
"""

from __future__ import annotations

import os
import shutil
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent.parent.parent
SOURCE_DB_PATH = BASE_DIR / "data" / "movie_analytics.db"
TMP_DB_PATH = Path("/tmp/movie_analytics.db")
FRONTEND_DIST = BASE_DIR / "web" / "frontend" / "dist"


def resolve_db_path() -> Path:
    """Use /tmp copy on read-only serverless filesystems (e.g. Vercel)."""
    if os.environ.get("VERCEL") or not os.access(SOURCE_DB_PATH.parent, os.W_OK):
        if not TMP_DB_PATH.exists() and SOURCE_DB_PATH.exists():
            shutil.copy2(SOURCE_DB_PATH, TMP_DB_PATH)
        return TMP_DB_PATH
    return SOURCE_DB_PATH


DB_PATH = resolve_db_path()

app = FastAPI(
    title="CineLedger API — Movie Ratings & Box-Office Intelligence",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


class WatchlistToggle(BaseModel):
    movie_id: int


class DiaryEntryCreate(BaseModel):
    movie_id: int
    user_rating: float = Field(ge=0.5, le=5.0)
    review_text: str = Field(default="", max_length=1500)
    watched_on: str | None = None


@app.get("/api/health")
def health() -> dict[str, Any]:
    with get_conn() as conn:
        count = conn.execute("SELECT COUNT(*) FROM fact_movie_metrics").fetchone()[0]
    return {"status": "ok", "movies_loaded": count}


@app.get("/api/genres")
def list_genres() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT
                g.genre_id,
                g.genre_name,
                COUNT(DISTINCT b.movie_id) AS movie_count,
                ROUND(AVG(f.vote_average), 3) AS avg_rating,
                ROUND(SUM(f.vote_average * f.vote_count) * 1.0 / NULLIF(SUM(f.vote_count), 0), 3) AS weighted_avg_rating,
                ROUND(SUM(f.revenue_usd * b.genre_weight), 2) AS attributed_revenue_usd,
                ROUND(SUM(f.revenue_usd), 2) AS full_membership_revenue_usd,
                ROUND(SUM(CASE WHEN f.is_financially_complete = 1 THEN f.profit_usd * b.genre_weight ELSE 0 END), 2) AS attributed_profit_usd,
                ROUND(SUM(CASE WHEN f.is_financially_complete = 1 THEN f.profit_usd ELSE 0 END), 2) AS full_membership_profit_usd,
                SUM(f.is_financially_complete) AS complete_financial_movies
            FROM dim_genre g
            JOIN bridge_movie_genre b ON g.genre_id = b.genre_id
            JOIN fact_movie_metrics f ON b.movie_id = f.movie_id
            WHERE g.genre_name <> 'Unspecified'
            GROUP BY g.genre_id, g.genre_name
            ORDER BY attributed_revenue_usd DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]


@app.get("/api/movies")
def list_movies(
    q: str = Query(default="", max_length=120),
    genre: str = Query(default="All"),
    decade: int | None = Query(default=None),
    min_rating: float = Query(default=0.0, ge=0.0, le=10.0),
    financially_complete: bool = Query(default=False),
    sort: str = Query(default="popularity"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=60),
) -> dict[str, Any]:
    where_clauses = ["1=1"]
    params: list[Any] = []

    if q.strip():
        like_q = f"%{q.strip()}%"
        where_clauses.append("(m.title LIKE ? OR dir.director_name LIKE ? OR m.top_cast LIKE ?)")
        params.extend([like_q, like_q, like_q])

    if genre and genre != "All":
        where_clauses.append(
            """
            EXISTS (
                SELECT 1
                FROM bridge_movie_genre b2
                JOIN dim_genre g2 ON b2.genre_id = g2.genre_id
                WHERE b2.movie_id = m.movie_id AND g2.genre_name = ?
            )
            """
        )
        params.append(genre)

    if decade is not None:
        where_clauses.append("d.release_decade = ?")
        params.append(decade)

    if min_rating > 0:
        where_clauses.append("f.vote_average >= ? AND f.vote_count >= 25")
        params.append(min_rating)

    if financially_complete:
        where_clauses.append("f.is_financially_complete = 1")

    sort_map = {
        "popularity": "f.popularity_score DESC",
        "profit": "COALESCE(f.profit_usd, -999999999999) DESC",
        "revenue": "f.revenue_usd DESC",
        "rating": "f.vote_average DESC, f.vote_count DESC",
        "roi": "COALESCE(f.roi_pct, -999999) DESC",
        "newest": "COALESCE(d.release_year, 0) DESC, f.popularity_score DESC",
    }
    order_sql = sort_map.get(sort, "f.popularity_score DESC")
    where_sql = " AND ".join(where_clauses)
    offset = (page - 1) * page_size

    with get_conn() as conn:
        total = conn.execute(
            f"""
            SELECT COUNT(*)
            FROM dim_movie m
            JOIN fact_movie_metrics f ON m.movie_id = f.movie_id
            JOIN dim_date d ON f.date_key = d.date_key
            JOIN dim_director dir ON f.director_id = dir.director_id
            WHERE {where_sql}
            """,
            params,
        ).fetchone()[0]

        rows = conn.execute(
            f"""
            SELECT
                m.movie_id,
                m.imdb_id,
                m.title,
                m.tagline,
                m.overview,
                m.poster_url,
                m.runtime_minutes,
                m.original_language,
                m.production_company,
                m.top_cast,
                d.release_year,
                d.release_decade,
                dir.director_name,
                f.budget_usd,
                f.revenue_usd,
                f.profit_usd,
                f.roi_pct,
                f.vote_average,
                f.vote_count,
                f.popularity_score,
                f.budget_tier,
                f.data_quality_flag,
                f.is_financially_complete,
                (
                    SELECT GROUP_CONCAT(g.genre_name, ' · ')
                    FROM bridge_movie_genre b
                    JOIN dim_genre g ON b.genre_id = g.genre_id
                    WHERE b.movie_id = m.movie_id
                    ORDER BY b.genre_rank
                ) AS genres_label,
                EXISTS(SELECT 1 FROM user_watchlist w WHERE w.movie_id = m.movie_id) AS in_watchlist
            FROM dim_movie m
            JOIN fact_movie_metrics f ON m.movie_id = f.movie_id
            JOIN dim_date d ON f.date_key = d.date_key
            JOIN dim_director dir ON f.director_id = dir.director_id
            WHERE {where_sql}
            ORDER BY {order_sql}
            LIMIT ? OFFSET ?
            """,
            [*params, page_size, offset],
        ).fetchall()

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "items": [dict(r) for r in rows],
    }


@app.get("/api/movies/{movie_id}")
def get_movie_detail(movie_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT
                m.*,
                d.full_date AS release_date,
                d.release_year,
                d.release_decade,
                dir.director_name,
                f.budget_usd,
                f.revenue_usd,
                f.profit_usd,
                f.roi_pct,
                f.vote_average,
                f.vote_count,
                f.popularity_score,
                f.genre_count,
                f.budget_tier,
                f.data_quality_flag,
                f.is_financially_complete,
                EXISTS(SELECT 1 FROM user_watchlist w WHERE w.movie_id = m.movie_id) AS in_watchlist
            FROM dim_movie m
            JOIN fact_movie_metrics f ON m.movie_id = f.movie_id
            JOIN dim_date d ON f.date_key = d.date_key
            JOIN dim_director dir ON f.director_id = dir.director_id
            WHERE m.movie_id = ?
            """,
            (movie_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Movie not found")

        genres = [
            r["genre_name"]
            for r in conn.execute(
                """
                SELECT g.genre_name
                FROM bridge_movie_genre b
                JOIN dim_genre g ON b.genre_id = g.genre_id
                WHERE b.movie_id = ?
                ORDER BY b.genre_rank
                """,
                (movie_id,),
            ).fetchall()
        ]

        diary_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT id, movie_id, user_rating, review_text, watched_on FROM user_diary WHERE movie_id = ? ORDER BY id DESC",
                (movie_id,),
            ).fetchall()
        ]

    item = dict(row)
    item["genres"] = genres
    item["diary_entries"] = diary_rows
    return item


@app.get("/api/analytics/overview")
def analytics_overview() -> dict[str, Any]:
    with get_conn() as conn:
        kpis = dict(
            conn.execute(
                """
                SELECT
                    COUNT(*) AS total_movies,
                    SUM(is_financially_complete) AS financially_complete_movies,
                    ROUND(SUM(revenue_usd), 2) AS total_revenue_usd,
                    ROUND(SUM(CASE WHEN is_financially_complete = 1 THEN profit_usd ELSE 0 END), 2) AS total_profit_usd,
                    ROUND(AVG(vote_average), 3) AS unweighted_avg_rating,
                    ROUND(SUM(vote_average * vote_count) * 1.0 / NULLIF(SUM(vote_count), 0), 3) AS weighted_avg_rating,
                    SUM(CASE WHEN budget_usd <= 0 THEN 1 ELSE 0 END) AS missing_budget_count,
                    SUM(CASE WHEN revenue_usd <= 0 THEN 1 ELSE 0 END) AS zero_revenue_count,
                    SUM(CASE WHEN genre_count > 1 THEN 1 ELSE 0 END) AS multi_genre_count
                FROM fact_movie_metrics
                """
            ).fetchone()
        )

        decades = [
            dict(r)
            for r in conn.execute(
                """
                SELECT
                    d.release_decade AS decade,
                    COUNT(f.movie_id) AS movie_count,
                    ROUND(AVG(f.vote_average), 2) AS avg_rating,
                    ROUND(SUM(f.revenue_usd), 2) AS total_revenue_usd,
                    ROUND(SUM(CASE WHEN f.is_financially_complete = 1 THEN f.profit_usd ELSE 0 END), 2) AS total_profit_usd
                FROM fact_movie_metrics f
                JOIN dim_date d ON f.date_key = d.date_key
                WHERE d.release_decade IS NOT NULL AND d.release_decade >= 1950
                GROUP BY d.release_decade
                ORDER BY d.release_decade
                """
            ).fetchall()
        ]

        yearly = [
            dict(r)
            for r in conn.execute(
                """
                SELECT *
                FROM vw_yearly_trends
                WHERE release_year >= 1980
                ORDER BY release_year
                """
            ).fetchall()
        ]

        budget_tiers = [
            dict(r)
            for r in conn.execute(
                """
                SELECT
                    budget_tier,
                    COUNT(*) AS movie_count,
                    SUM(is_financially_complete) AS complete_count,
                    ROUND(AVG(vote_average), 2) AS avg_rating,
                    ROUND(AVG(CASE WHEN is_financially_complete = 1 THEN profit_usd END), 2) AS avg_profit_usd,
                    ROUND(AVG(roi_pct), 1) AS avg_roi_pct
                FROM fact_movie_metrics
                GROUP BY budget_tier
                ORDER BY movie_count DESC
                """
            ).fetchall()
        ]

        top_profit = [
            dict(r)
            for r in conn.execute("SELECT * FROM vw_top_profit_movies LIMIT 10").fetchall()
        ]

        top_directors = [
            dict(r)
            for r in conn.execute(
                """
                SELECT
                    dir.director_name,
                    COUNT(*) AS complete_films,
                    ROUND(AVG(f.vote_average), 2) AS avg_rating,
                    ROUND(SUM(f.revenue_usd), 2) AS total_revenue_usd,
                    ROUND(SUM(f.profit_usd), 2) AS total_profit_usd
                FROM fact_movie_metrics f
                JOIN dim_director dir ON f.director_id = dir.director_id
                WHERE f.is_financially_complete = 1 AND dir.director_name <> 'Unknown'
                GROUP BY dir.director_name
                HAVING COUNT(*) >= 3
                ORDER BY total_profit_usd DESC
                LIMIT 12
                """
            ).fetchall()
        ]

        dq_breakdown = [
            dict(r)
            for r in conn.execute(
                """
                SELECT source_file, issue_code, severity, COUNT(*) AS issue_count
                FROM data_quality_log
                GROUP BY source_file, issue_code, severity
                ORDER BY issue_count DESC
                """
            ).fetchall()
        ]

    genres = list_genres()
    return {
        "kpis": kpis,
        "genres": genres,
        "decades": decades,
        "yearly": yearly,
        "budget_tiers": budget_tiers,
        "top_profit_movies": top_profit,
        "top_directors": top_directors,
        "dq_breakdown": dq_breakdown,
    }


@app.get("/api/watchlist")
def get_watchlist() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT
                w.added_at,
                m.movie_id,
                m.title,
                m.poster_url,
                m.runtime_minutes,
                d.release_year,
                dir.director_name,
                f.vote_average,
                f.profit_usd,
                f.revenue_usd
            FROM user_watchlist w
            JOIN dim_movie m ON w.movie_id = m.movie_id
            JOIN fact_movie_metrics f ON m.movie_id = f.movie_id
            JOIN dim_date d ON f.date_key = d.date_key
            JOIN dim_director dir ON f.director_id = dir.director_id
            ORDER BY w.added_at DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/watchlist/toggle")
def toggle_watchlist(payload: WatchlistToggle) -> dict[str, Any]:
    with get_conn() as conn:
        exists = conn.execute(
            "SELECT 1 FROM dim_movie WHERE movie_id = ?", (payload.movie_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Movie not found")

        in_list = conn.execute(
            "SELECT 1 FROM user_watchlist WHERE movie_id = ?", (payload.movie_id,)
        ).fetchone()
        if in_list:
            conn.execute("DELETE FROM user_watchlist WHERE movie_id = ?", (payload.movie_id,))
            state = False
        else:
            now_iso = datetime.now(timezone.utc).isoformat()
            conn.execute(
                "INSERT INTO user_watchlist (movie_id, added_at) VALUES (?, ?)",
                (payload.movie_id, now_iso),
            )
            state = True
        conn.commit()
    return {"movie_id": payload.movie_id, "in_watchlist": state}


@app.get("/api/diary")
def get_diary() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT
                u.id,
                u.movie_id,
                u.user_rating,
                u.review_text,
                u.watched_on,
                m.title,
                m.poster_url,
                d.release_year,
                dir.director_name,
                f.vote_average
            FROM user_diary u
            JOIN dim_movie m ON u.movie_id = m.movie_id
            JOIN fact_movie_metrics f ON m.movie_id = f.movie_id
            JOIN dim_date d ON f.date_key = d.date_key
            JOIN dim_director dir ON f.director_id = dir.director_id
            ORDER BY u.id DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/diary")
def add_diary_entry(payload: DiaryEntryCreate) -> dict[str, Any]:
    watched_on = payload.watched_on or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with get_conn() as conn:
        exists = conn.execute(
            "SELECT 1 FROM dim_movie WHERE movie_id = ?", (payload.movie_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Movie not found")
        cur = conn.execute(
            """
            INSERT INTO user_diary (movie_id, user_rating, review_text, watched_on)
            VALUES (?, ?, ?, ?)
            """,
            (payload.movie_id, payload.user_rating, payload.review_text.strip(), watched_on),
        )
        conn.commit()
        entry_id = cur.lastrowid
    return {
        "id": entry_id,
        "movie_id": payload.movie_id,
        "user_rating": payload.user_rating,
        "review_text": payload.review_text.strip(),
        "watched_on": watched_on,
    }


@app.delete("/api/diary/{entry_id}")
def delete_diary_entry(entry_id: int) -> dict[str, Any]:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM user_diary WHERE id = ?", (entry_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Diary entry not found")
    return {"deleted": entry_id}


if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        target = FRONTEND_DIST / full_path
        if full_path and target.exists() and target.is_file():
            return FileResponse(target)
        return FileResponse(FRONTEND_DIST / "index.html")
