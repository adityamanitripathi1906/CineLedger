"""
Project 22: Movie Ratings and Box-Office Analysis
Star-Schema ETL Pipeline

Merges and cleans four public TMDB datasets:
  1. data/raw/tmdb_5000_movies.csv
  2. data/raw/tmdb_5000_credits.csv
  3. data/raw/movies_metadata.csv (audited for corrupt/duplicate rows; supplies imdb_id & fallback posters)
  4. data/raw/tmdb_9000_posters.csv (supplies verified modern TMDB poster URLs)

Produces Kimball Star-Schema CSVs in data/processed/ and loads data/movie_analytics.db (SQLite).
"""

from __future__ import annotations

import ast
import json
import sqlite3
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd


BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = BASE_DIR / "data" / "raw"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
DB_PATH = BASE_DIR / "data" / "movie_analytics.db"


def parse_json_field(raw_val: Any) -> list[dict[str, Any]]:
    """Safely parse JSON or Python-literal list-of-dicts strings."""
    if pd.isna(raw_val):
        return []
    text = str(raw_val).strip()
    if not text or text == "[]":
        return []
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, list) else []
    except json.JSONDecodeError:
        try:
            parsed = ast.literal_eval(text)
            return parsed if isinstance(parsed, list) else []
        except (ValueError, SyntaxError):
            return []


def extract_director(crew_raw: Any) -> str:
    """Extract primary director name from TMDB crew JSON."""
    crew = parse_json_field(crew_raw)
    for member in crew:
        if member.get("job") == "Director" and member.get("name"):
            return str(member["name"]).strip()
    return "Unknown"


def extract_top_cast(cast_raw: Any, limit: int = 5) -> str:
    """Extract top N billed actors as a pipe-delimited string."""
    cast = parse_json_field(cast_raw)
    names = [str(m["name"]).strip() for m in cast[:limit] if m.get("name")]
    return " | ".join(names)


def extract_names_list(raw_val: Any, limit: int | None = None) -> list[str]:
    """Extract list of `name` values from a TMDB JSON array field."""
    items = parse_json_field(raw_val)
    names = [str(item["name"]).strip() for item in items if item.get("name")]
    return names[:limit] if limit else names


def classify_budget_tier(budget: float) -> str:
    """Classify movie production budget into industry tiers."""
    if pd.isna(budget) or budget <= 0:
        return "Unreported"
    if budget < 10_000:
        return "Micro / Placeholder (<$10K)"
    if budget < 15_000_000:
        return "Indie (<$15M)"
    if budget < 50_000_000:
        return "Mid-Budget ($15M-$50M)"
    if budget < 120_000_000:
        return "Studio Tentpole ($50M-$120M)"
    return "Blockbuster ($120M+)"


def normalize_title(value: Any) -> str:
    """Normalize title text for cross-dataset poster matching."""
    if pd.isna(value):
        return ""
    return " ".join(str(value).lower().strip().split())


def load_and_audit_metadata(dq_issues: list[dict[str, Any]]) -> pd.DataFrame:
    """Load movies_metadata.csv, quarantine corrupt/duplicate rows, and return clean lookup."""
    meta_path = RAW_DIR / "movies_metadata.csv"
    mm = pd.read_csv(meta_path, low_memory=False)
    mm["id_num"] = pd.to_numeric(mm["id"], errors="coerce")

    bad_rows = mm[mm["id_num"].isna()]
    for idx, row in bad_rows.iterrows():
        dq_issues.append(
            {
                "source_file": "movies_metadata.csv",
                "movie_id": None,
                "title": str(row.get("title", "CORRUPT_ROW"))[:120],
                "issue_code": "CORRUPT_SHIFTED_ROW",
                "severity": "HIGH",
                "details": f"Row {idx} has non-numeric id={row.get('id')!r}; quarantined.",
            }
        )

    mm_valid = mm.dropna(subset=["id_num"]).copy()
    mm_valid["movie_id"] = mm_valid["id_num"].astype(int)

    dup_mask = mm_valid.duplicated(subset=["movie_id"], keep="first")
    for _, row in mm_valid[dup_mask].iterrows():
        dq_issues.append(
            {
                "source_file": "movies_metadata.csv",
                "movie_id": int(row["movie_id"]),
                "title": str(row.get("title", ""))[:120],
                "issue_code": "DUPLICATE_MOVIE_ID",
                "severity": "MEDIUM",
                "details": f"Duplicate movie_id={int(row['movie_id'])} deduplicated (first kept).",
            }
        )

    mm_clean = mm_valid.drop_duplicates(subset=["movie_id"], keep="first").copy()
    mm_clean["meta_poster_url"] = mm_clean["poster_path"].apply(
        lambda p: f"https://image.tmdb.org/t/p/w500{p}"
        if isinstance(p, str) and p.startswith("/")
        else None
    )
    return mm_clean[["movie_id", "imdb_id", "meta_poster_url", "adult"]]


def load_modern_posters() -> tuple[dict[tuple[str, int], str], dict[str, str]]:
    """Build title+year and title-only lookup from tmdb_9000_posters.csv."""
    posters_path = RAW_DIR / "tmdb_9000_posters.csv"
    p9 = pd.read_csv(posters_path, lineterminator="\n")
    p9["norm_title"] = p9["Title"].apply(normalize_title)
    p9["year"] = pd.to_datetime(p9["Release_Date"], errors="coerce").dt.year
    p9["poster_w500"] = p9["Poster_Url"].fillna("").astype(str).str.replace("/original/", "/w500/", regex=False)

    by_title_year: dict[tuple[str, int], str] = {}
    by_title: dict[str, str] = {}
    for _, row in p9.iterrows():
        url = str(row["poster_w500"] or "")
        if not url.startswith("http"):
            continue
        nt = row["norm_title"]
        if not nt:
            continue
        if pd.notna(row["year"]):
            by_title_year.setdefault((nt, int(row["year"])), url)
        by_title.setdefault(nt, url)
    return by_title_year, by_title


def build_star_schema() -> dict[str, int]:
    """Execute full ETL pipeline and persist CSVs + SQLite database."""
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    dq_issues: list[dict[str, Any]] = []

    movies = pd.read_csv(RAW_DIR / "tmdb_5000_movies.csv")
    credits = pd.read_csv(RAW_DIR / "tmdb_5000_credits.csv")
    meta_lookup = load_and_audit_metadata(dq_issues)
    poster_ty, poster_t = load_modern_posters()

    # Merge movies + credits (movie_id) + metadata enrichment
    credits_sub = credits.rename(columns={"movie_id": "id"})[["id", "cast", "crew"]]
    merged = movies.merge(credits_sub, on="id", how="left", validate="one_to_one")
    merged = merged.merge(meta_lookup, left_on="id", right_on="movie_id", how="left")

    # Coerce numeric types safely
    merged["movie_id"] = merged["id"].astype(int)
    merged["budget_usd"] = pd.to_numeric(merged["budget"], errors="coerce").fillna(0.0)
    merged["revenue_usd"] = pd.to_numeric(merged["revenue"], errors="coerce").fillna(0.0)
    merged["vote_average"] = pd.to_numeric(merged["vote_average"], errors="coerce").fillna(0.0)
    merged["vote_count"] = pd.to_numeric(merged["vote_count"], errors="coerce").fillna(0).astype(int)
    merged["popularity_score"] = pd.to_numeric(merged["popularity"], errors="coerce").fillna(0.0)
    merged["runtime_minutes"] = pd.to_numeric(merged["runtime"], errors="coerce")

    # Parse release_date
    parsed_dates = pd.to_datetime(merged["release_date"], errors="coerce")
    merged["parsed_date"] = parsed_dates
    merged["release_year"] = parsed_dates.dt.year

    # Extract credits & metadata
    merged["director_name"] = merged["crew"].apply(extract_director)
    merged["top_cast"] = merged["cast"].apply(extract_top_cast)
    merged["keywords_summary"] = merged["keywords"].apply(lambda x: " | ".join(extract_names_list(x, limit=6)))
    merged["production_company_primary"] = merged["production_companies"].apply(
        lambda x: (extract_names_list(x, limit=1) or ["Independent / Unknown"])[0]
    )

    # Resolve best poster URL (modern 9000plus CDN first, then movies_metadata fallback)
    def resolve_poster(row: pd.Series) -> str:
        nt = normalize_title(row["title"])
        yr = row["release_year"]
        if pd.notna(yr) and (nt, int(yr)) in poster_ty:
            return poster_ty[(nt, int(yr))]
        if nt in poster_t:
            return poster_t[nt]
        if pd.notna(row.get("meta_poster_url")):
            return str(row["meta_poster_url"])
        return ""

    merged["poster_url"] = merged.apply(resolve_poster, axis=1)

    # Audit data-quality test cases on core 4,803 movies
    for _, row in merged.iterrows():
        mid = int(row["movie_id"])
        title = str(row["title"])
        b = float(row["budget_usd"])
        r = float(row["revenue_usd"])
        if b <= 0:
            dq_issues.append(
                {
                    "source_file": "tmdb_5000_movies.csv",
                    "movie_id": mid,
                    "title": title[:120],
                    "issue_code": "MISSING_BUDGET",
                    "severity": "MEDIUM",
                    "details": "budget == 0; excluded from profit and ROI calculations.",
                }
            )
        elif b < 10_000:
            dq_issues.append(
                {
                    "source_file": "tmdb_5000_movies.csv",
                    "movie_id": mid,
                    "title": title[:120],
                    "issue_code": "PLACEHOLDER_BUDGET",
                    "severity": "LOW",
                    "details": f"budget=${b:,.0f} (<$10,000); excluded from ROI denominator.",
                }
            )
        if r <= 0:
            dq_issues.append(
                {
                    "source_file": "tmdb_5000_movies.csv",
                    "movie_id": mid,
                    "title": title[:120],
                    "issue_code": "ZERO_REVENUE",
                    "severity": "MEDIUM",
                    "details": "revenue == 0; excluded from profit and ROI calculations.",
                }
            )
        if pd.isna(row["parsed_date"]):
            dq_issues.append(
                {
                    "source_file": "tmdb_5000_movies.csv",
                    "movie_id": mid,
                    "title": title[:120],
                    "issue_code": "MISSING_RELEASE_DATE",
                    "severity": "HIGH",
                    "details": "Missing release_date; mapped to surrogate date_key = -1.",
                }
            )
        if pd.isna(row["runtime_minutes"]) or float(row["runtime_minutes"]) <= 0:
            dq_issues.append(
                {
                    "source_file": "tmdb_5000_movies.csv",
                    "movie_id": mid,
                    "title": title[:120],
                    "issue_code": "MISSING_OR_ZERO_RUNTIME",
                    "severity": "LOW",
                    "details": f"runtime={row['runtime_minutes']!r}; coerced to NULL where <= 0.",
                }
            )

    # Parse genres & build DIM_GENRE + BRIDGE_MOVIE_GENRE
    genre_map: dict[int, str] = {}
    bridge_rows: list[dict[str, Any]] = []
    genre_counts: dict[int, int] = {}

    for _, row in merged.iterrows():
        mid = int(row["movie_id"])
        genres = parse_json_field(row["genres"])
        # Deduplicate genres within the same movie while preserving order
        seen_gids: list[tuple[int, str]] = []
        for g in genres:
            gid = g.get("id")
            gname = str(g.get("name", "")).strip()
            if gid is not None and gname and all(existing[0] != int(gid) for existing in seen_gids):
                seen_gids.append((int(gid), gname))
                genre_map[int(gid)] = gname

        if not seen_gids:
            seen_gids = [(-1, "Unspecified")]
            genre_map[-1] = "Unspecified"
            dq_issues.append(
                {
                    "source_file": "tmdb_5000_movies.csv",
                    "movie_id": mid,
                    "title": str(row["title"])[:120],
                    "issue_code": "MISSING_GENRES",
                    "severity": "LOW",
                    "details": "Empty genres array; assigned to Unspecified (-1).",
                }
            )

        gcount = len(seen_gids)
        genre_counts[mid] = gcount
        weight = 1.0 / gcount
        for rank, (gid, _) in enumerate(seen_gids, start=1):
            bridge_rows.append(
                {
                    "movie_id": mid,
                    "genre_id": gid,
                    "genre_rank": rank,
                    "genre_weight": weight,
                }
            )

    dim_genre = pd.DataFrame(
        [{"genre_id": gid, "genre_name": gname} for gid, gname in sorted(genre_map.items(), key=lambda x: x[1])]
    )
    bridge_movie_genre = pd.DataFrame(bridge_rows)

    # Build DIM_DIRECTOR
    unique_directors = sorted(merged["director_name"].unique())
    director_to_id = {name: idx for idx, name in enumerate(unique_directors, start=1)}
    dim_director = pd.DataFrame(
        [{"director_id": did, "director_name": name} for name, did in director_to_id.items()]
    )

    # Build DIM_DATE
    valid_dates = merged["parsed_date"].dropna().dt.normalize().drop_duplicates().sort_values()
    date_records = [
        {
            "date_key": -1,
            "full_date": None,
            "release_year": None,
            "release_decade": None,
            "release_quarter": None,
            "release_month": None,
            "month_name": "Unknown",
        }
    ]
    for dt in valid_dates:
        yr = int(dt.year)
        date_records.append(
            {
                "date_key": int(dt.strftime("%Y%m%d")),
                "full_date": dt.strftime("%Y-%m-%d"),
                "release_year": yr,
                "release_decade": (yr // 10) * 10,
                "release_quarter": int((dt.month - 1) // 3 + 1),
                "release_month": int(dt.month),
                "month_name": dt.strftime("%B"),
            }
        )
    dim_date = pd.DataFrame(date_records)

    # Build DIM_MOVIE
    dim_movie = pd.DataFrame(
        {
            "movie_id": merged["movie_id"],
            "imdb_id": merged["imdb_id"].fillna(""),
            "title": merged["title"].fillna("Untitled"),
            "original_title": merged["original_title"].fillna(""),
            "original_language": merged["original_language"].fillna("en"),
            "tagline": merged["tagline"].fillna(""),
            "overview": merged["overview"].fillna(""),
            "poster_url": merged["poster_url"].fillna(""),
            "homepage_url": merged["homepage"].fillna(""),
            "runtime_minutes": merged["runtime_minutes"].where(merged["runtime_minutes"] > 0, np.nan),
            "status": merged["status"].fillna("Released"),
            "production_company": merged["production_company_primary"],
            "top_cast": merged["top_cast"],
            "keywords_summary": merged["keywords_summary"],
        }
    )

    # Build FACT_MOVIE_METRICS
    def compute_date_key(dt: pd.Timestamp) -> int:
        return -1 if pd.isna(dt) else int(dt.strftime("%Y%m%d"))

    both_valid = (merged["budget_usd"] > 0) & (merged["revenue_usd"] > 0)
    roi_valid = (merged["budget_usd"] >= 10_000) & (merged["revenue_usd"] > 0)

    def dq_flag(row: pd.Series) -> str:
        flags: list[str] = []
        if row["budget_usd"] <= 0:
            flags.append("NO_BUDGET")
        elif row["budget_usd"] < 10_000:
            flags.append("LOW_PLACEHOLDER_BUDGET")
        if row["revenue_usd"] <= 0:
            flags.append("NO_REVENUE")
        if pd.isna(row["parsed_date"]):
            flags.append("NO_DATE")
        return "|".join(flags) if flags else "CLEAN"

    fact_movie_metrics = pd.DataFrame(
        {
            "movie_id": merged["movie_id"],
            "date_key": merged["parsed_date"].apply(compute_date_key),
            "director_id": merged["director_name"].map(director_to_id),
            "budget_usd": merged["budget_usd"].round(2),
            "revenue_usd": merged["revenue_usd"].round(2),
            "profit_usd": np.where(both_valid, merged["revenue_usd"] - merged["budget_usd"], np.nan),
            "roi_pct": np.where(
                roi_valid,
                ((merged["revenue_usd"] - merged["budget_usd"]) / merged["budget_usd"]) * 100.0,
                np.nan,
            ),
            "vote_average": merged["vote_average"].round(2),
            "vote_count": merged["vote_count"],
            "popularity_score": merged["popularity_score"].round(4),
            "genre_count": merged["movie_id"].map(genre_counts),
            "budget_tier": merged["budget_usd"].apply(classify_budget_tier),
            "data_quality_flag": merged.apply(dq_flag, axis=1),
            "is_financially_complete": both_valid.astype(int),
        }
    )

    dq_df = pd.DataFrame(dq_issues)

    # Save Star Schema CSVs
    dim_movie.to_csv(PROCESSED_DIR / "dim_movie.csv", index=False)
    dim_genre.to_csv(PROCESSED_DIR / "dim_genre.csv", index=False)
    dim_date.to_csv(PROCESSED_DIR / "dim_date.csv", index=False)
    dim_director.to_csv(PROCESSED_DIR / "dim_director.csv", index=False)
    bridge_movie_genre.to_csv(PROCESSED_DIR / "bridge_movie_genre.csv", index=False)
    fact_movie_metrics.to_csv(PROCESSED_DIR / "fact_movie_metrics.csv", index=False)
    dq_df.to_csv(PROCESSED_DIR / "data_quality_issues.csv", index=False)

    # Load into SQLite mirror database
    if DB_PATH.exists():
        DB_PATH.unlink()
    conn = sqlite3.connect(DB_PATH)
    try:
        dim_movie.to_sql("dim_movie", conn, if_exists="replace", index=False)
        dim_genre.to_sql("dim_genre", conn, if_exists="replace", index=False)
        dim_date.to_sql("dim_date", conn, if_exists="replace", index=False)
        dim_director.to_sql("dim_director", conn, if_exists="replace", index=False)
        bridge_movie_genre.to_sql("bridge_movie_genre", conn, if_exists="replace", index=False)
        fact_movie_metrics.to_sql("fact_movie_metrics", conn, if_exists="replace", index=False)
        dq_df.to_sql("data_quality_log", conn, if_exists="replace", index=False)

        # Create indexes and user engagement tables for the web app
        cur = conn.cursor()
        cur.executescript(
            """
            CREATE INDEX IF NOT EXISTS idx_fact_movie ON fact_movie_metrics(movie_id);
            CREATE INDEX IF NOT EXISTS idx_fact_date ON fact_movie_metrics(date_key);
            CREATE INDEX IF NOT EXISTS idx_fact_director ON fact_movie_metrics(director_id);
            CREATE INDEX IF NOT EXISTS idx_bridge_movie ON bridge_movie_genre(movie_id);
            CREATE INDEX IF NOT EXISTS idx_bridge_genre ON bridge_movie_genre(genre_id);

            CREATE TABLE IF NOT EXISTS user_watchlist (
                movie_id INTEGER PRIMARY KEY,
                added_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_diary (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                movie_id INTEGER NOT NULL,
                user_rating REAL NOT NULL,
                review_text TEXT DEFAULT '',
                watched_on TEXT NOT NULL
            );

            CREATE VIEW IF NOT EXISTS vw_genre_summary AS
            SELECT
                g.genre_id,
                g.genre_name,
                COUNT(DISTINCT b.movie_id) AS movie_count,
                ROUND(AVG(f.vote_average), 3) AS avg_rating,
                ROUND(SUM(f.vote_average * f.vote_count) * 1.0 / NULLIF(SUM(f.vote_count), 0), 3) AS weighted_avg_rating,
                ROUND(SUM(f.revenue_usd * b.genre_weight), 2) AS attributed_revenue_usd,
                ROUND(SUM(CASE WHEN f.is_financially_complete = 1 THEN f.profit_usd * b.genre_weight ELSE 0 END), 2) AS attributed_profit_usd,
                ROUND(AVG(CASE WHEN f.revenue_usd > 0 THEN f.revenue_usd END), 2) AS avg_movie_revenue_usd,
                SUM(f.is_financially_complete) AS complete_financial_movies
            FROM dim_genre g
            JOIN bridge_movie_genre b ON g.genre_id = b.genre_id
            JOIN fact_movie_metrics f ON b.movie_id = f.movie_id
            GROUP BY g.genre_id, g.genre_name;

            CREATE VIEW IF NOT EXISTS vw_top_profit_movies AS
            SELECT
                m.movie_id,
                m.title,
                d.release_year,
                dir.director_name,
                f.budget_usd,
                f.revenue_usd,
                f.profit_usd,
                f.roi_pct,
                f.vote_average,
                f.vote_count,
                m.poster_url
            FROM fact_movie_metrics f
            JOIN dim_movie m ON f.movie_id = m.movie_id
            JOIN dim_date d ON f.date_key = d.date_key
            JOIN dim_director dir ON f.director_id = dir.director_id
            WHERE f.is_financially_complete = 1
            ORDER BY f.profit_usd DESC;

            CREATE VIEW IF NOT EXISTS vw_yearly_trends AS
            SELECT
                d.release_year,
                d.release_decade,
                COUNT(f.movie_id) AS movie_count,
                ROUND(AVG(f.vote_average), 3) AS avg_rating,
                ROUND(SUM(f.revenue_usd), 2) AS total_revenue_usd,
                ROUND(SUM(CASE WHEN f.is_financially_complete = 1 THEN f.profit_usd ELSE 0 END), 2) AS total_profit_usd
            FROM fact_movie_metrics f
            JOIN dim_date d ON f.date_key = d.date_key
            WHERE d.release_year IS NOT NULL
            GROUP BY d.release_year, d.release_decade
            ORDER BY d.release_year;
            """
        )
        conn.commit()
    finally:
        conn.close()

    return {
        "dim_movie": len(dim_movie),
        "dim_genre": len(dim_genre),
        "dim_date": len(dim_date),
        "dim_director": len(dim_director),
        "bridge_movie_genre": len(bridge_movie_genre),
        "fact_movie_metrics": len(fact_movie_metrics),
        "data_quality_issues": len(dq_df),
        "posters_resolved": int((dim_movie["poster_url"] != "").sum()),
    }


if __name__ == "__main__":
    summary = build_star_schema()
    print("Star-Schema ETL completed:")
    for key, value in summary.items():
        print(f"  {key}: {value:,}")
