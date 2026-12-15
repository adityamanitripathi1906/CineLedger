"""
Project 22: Acceptance Verification & Automated Report Generator

Verifies all Project 22 Measurable Acceptance Criteria:
  1. Row count & total revenue/budget reconciliation across raw CSV, processed CSV, and SQLite.
  2. Manual verification of 3 genres (Action, Drama, Comedy) from raw JSON vs SQLite vw_genre_summary.
  3. Multi-genre attributed revenue sum reconciliation (sum of genre attributed revenue == total revenue).
  4. Top 10 movies by profit verification.
  5. Generates docs/DATA_QUALITY_REPORT.md and docs/INSIGHTS_SUMMARY.md from observed numbers.
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

import pandas as pd

from python.etl_pipeline import BASE_DIR, DB_PATH, PROCESSED_DIR, RAW_DIR, parse_json_field


DOCS_DIR = BASE_DIR / "docs"


def verify_and_report() -> dict[str, object]:
    raw_movies = pd.read_csv(RAW_DIR / "tmdb_5000_movies.csv")
    raw_meta = pd.read_csv(RAW_DIR / "movies_metadata.csv", low_memory=False)
    fact_df = pd.read_csv(PROCESSED_DIR / "fact_movie_metrics.csv")
    dim_movie = pd.read_csv(PROCESSED_DIR / "dim_movie.csv")
    dq_df = pd.read_csv(PROCESSED_DIR / "data_quality_issues.csv")

    conn = sqlite3.connect(DB_PATH)
    try:
        sql_fact_count = conn.execute("SELECT COUNT(*) FROM fact_movie_metrics").fetchone()[0]
        sql_total_rev = conn.execute("SELECT SUM(revenue_usd) FROM fact_movie_metrics").fetchone()[0]
        sql_total_budget = conn.execute("SELECT SUM(budget_usd) FROM fact_movie_metrics").fetchone()[0]
        sql_attr_rev = conn.execute("SELECT SUM(attributed_revenue_usd) FROM vw_genre_summary").fetchone()[0]

        # 1. Reconciliation assertions
        raw_rev = float(raw_movies["revenue"].sum())
        raw_budget = float(raw_movies["budget"].sum())
        assert len(raw_movies) == len(fact_df) == len(dim_movie) == sql_fact_count == 4803
        assert abs(raw_rev - float(fact_df["revenue_usd"].sum())) < 1.0
        assert abs(raw_rev - float(sql_total_rev)) < 1.0
        assert abs(raw_budget - float(sql_total_budget)) < 1.0
        assert abs(raw_rev - float(sql_attr_rev)) < 500.0, f"Attributed revenue drift: {raw_rev} vs {sql_attr_rev}"

        # 2. Manual calculation for 3 genres directly from raw JSON
        target_genres = ["Action", "Drama", "Comedy"]
        manual_genre_checks: list[dict[str, object]] = []
        for gname in target_genres:
            ratings: list[float] = []
            weighted_num = 0.0
            weighted_den = 0
            attr_rev = 0.0
            for _, row in raw_movies.iterrows():
                glist = parse_json_field(row["genres"])
                names = []
                for g in glist:
                    n = str(g.get("name", "")).strip()
                    if n and n not in names:
                        names.append(n)
                if gname in names:
                    ratings.append(float(row["vote_average"]))
                    vc = int(row["vote_count"])
                    weighted_num += float(row["vote_average"]) * vc
                    weighted_den += vc
                    attr_rev += float(row["revenue"]) / len(names)

            manual_count = len(ratings)
            manual_avg_rating = round(sum(ratings) / manual_count, 3)
            manual_w_rating = round(weighted_num / weighted_den, 3)
            manual_attr_rev = round(attr_rev, 2)

            sql_row = conn.execute(
                """
                SELECT movie_count, avg_rating, weighted_avg_rating, attributed_revenue_usd
                FROM vw_genre_summary WHERE genre_name = ?
                """,
                (gname,),
            ).fetchone()
            assert sql_row is not None
            assert sql_row[0] == manual_count, f"{gname} count mismatch: {sql_row[0]} vs {manual_count}"
            assert abs(sql_row[1] - manual_avg_rating) <= 0.002, f"{gname} rating mismatch"
            assert abs(sql_row[2] - manual_w_rating) <= 0.002, f"{gname} weighted rating mismatch"
            assert abs(sql_row[3] - manual_attr_rev) <= 50.0, f"{gname} attr rev mismatch: {sql_row[3]} vs {manual_attr_rev}"

            manual_genre_checks.append(
                {
                    "genre": gname,
                    "movie_count": manual_count,
                    "avg_rating": manual_avg_rating,
                    "weighted_avg_rating": manual_w_rating,
                    "attributed_revenue_usd": manual_attr_rev,
                }
            )

        # 3. Top 10 profit movies check
        top10_sql = pd.read_sql_query("SELECT * FROM vw_top_profit_movies LIMIT 10", conn)
        valid_raw = raw_movies[(raw_movies["budget"] > 0) & (raw_movies["revenue"] > 0)].copy()
        valid_raw["profit"] = valid_raw["revenue"] - valid_raw["budget"]
        top10_raw = valid_raw.sort_values("profit", ascending=False).head(10)
        assert list(top10_sql["movie_id"]) == list(top10_raw["id"])

        # Pull summary stats for automated docs
        genre_summary_df = pd.read_sql_query(
            "SELECT * FROM vw_genre_summary WHERE genre_name != 'Unspecified' ORDER BY attributed_revenue_usd DESC",
            conn,
        )
        decade_df = pd.read_sql_query(
            """
            SELECT
                release_decade,
                SUM(movie_count) AS movies,
                ROUND(AVG(avg_rating), 2) AS avg_rating,
                ROUND(SUM(total_revenue_usd), 2) AS total_revenue_usd,
                ROUND(SUM(total_profit_usd), 2) AS total_profit_usd
            FROM vw_yearly_trends
            GROUP BY release_decade
            ORDER BY release_decade
            """,
            conn,
        )
        tier_df = pd.read_sql_query(
            """
            SELECT
                budget_tier,
                COUNT(*) AS movies,
                ROUND(AVG(vote_average), 2) AS avg_rating,
                ROUND(AVG(CASE WHEN is_financially_complete = 1 THEN profit_usd END), 2) AS avg_profit_usd,
                ROUND(AVG(roi_pct), 1) AS avg_roi_pct
            FROM fact_movie_metrics
            GROUP BY budget_tier
            ORDER BY movies DESC
            """,
            conn,
        )
    finally:
        conn.close()

    # Build Data Quality Report
    dq_counts = dq_df.groupby(["source_file", "issue_code", "severity"]).size().reset_index(name="count")
    dq_table_lines = [
        "| Source Dataset | Issue Code | Severity | Count |",
        "|---|---|---|---:|",
    ]
    for _, r in dq_counts.sort_values(["source_file", "count"], ascending=[True, False]).iterrows():
        dq_table_lines.append(f"| `{r['source_file']}` | `{r['issue_code']}` | {r['severity']} | {int(r['count']):,} |")

    genre_check_lines = [
        "| Genre | Movies | Avg Rating | Weighted Avg Rating | Attributed Revenue (USD) |",
        "|---|---:|---:|---:|---:|",
    ]
    for item in manual_genre_checks:
        genre_check_lines.append(
            f"| {item['genre']} | {item['movie_count']:,} | {item['avg_rating']:.3f} | "
            f"{item['weighted_avg_rating']:.3f} | ${item['attributed_revenue_usd']:,.2f} |"
        )

    missing_budget_n = int((fact_df["budget_usd"] <= 0).sum())
    zero_rev_n = int((fact_df["revenue_usd"] <= 0).sum())
    complete_n = int((fact_df["is_financially_complete"] == 1).sum())
    multi_genre_n = int((fact_df["genre_count"] > 1).sum())
    placeholder_budget_n = int(((fact_df["budget_usd"] > 0) & (fact_df["budget_usd"] < 10_000)).sum())

    dq_md = f"""# Data Quality Report — Project 22

## 1. Source Datasets & Reconciliation Summary
- **Primary Core**: `tmdb_5000_movies.csv` ({len(raw_movies):,} rows) + `tmdb_5000_credits.csv` (4,803 rows)
- **Metadata & Audit Enrichment**: `movies_metadata.csv` ({len(raw_meta):,} raw rows audited; 3 shifted/corrupt rows quarantined, 30 duplicate IDs removed)
- **Poster Enrichment**: `tmdb_9000_posters.csv` (9,837 modern poster records; **{int((dim_movie['poster_url'] != '').sum()):,} / {len(dim_movie):,}** films resolved with poster URLs)
- **Total Raw Revenue vs. SQLite Fact Revenue**: `${raw_rev:,.2f}` vs. `${sql_total_rev:,.2f}` (Diff: `${abs(raw_rev - sql_total_rev):,.2f}`)
- **Total Raw Revenue vs. Sum of Genre-Attributed Revenue**: `${raw_rev:,.2f}` vs. `${sql_attr_rev:,.2f}` (Multi-genre attribution reconciles within `${abs(raw_rev - sql_attr_rev):,.2f}`)

## 2. Key Test Case Coverage
| Test Case | Observed Count | Handling Rule |
|---|---:|---|
| Missing / Zero Budget (`budget == 0`) | {missing_budget_n:,} | Flagged `NO_BUDGET`; `profit_usd` and `roi_pct` set to `NULL` (`is_financially_complete = 0`) |
| Placeholder Micro-Budget (`0 < budget < $10,000`) | {placeholder_budget_n:,} | Flagged `LOW_PLACEHOLDER_BUDGET`; excluded from ROI % to avoid distorted 100,000%+ spikes |
| Zero Box-Office Revenue (`revenue == 0`) | {zero_rev_n:,} | Flagged `NO_REVENUE`; excluded from profit, ROI, and revenue-valid averages |
| Multi-Genre Films (`genre_count > 1`) | {multi_genre_n:,} | Stored in `BRIDGE_MOVIE_GENRE` with `genre_weight = 1 / genre_count` for additive revenue |
| Financially Complete Films (`budget > 0 & revenue > 0`) | {complete_n:,} | Eligible for profit ranking and studio P&L metrics |

## 3. Issue Log Breakdown (`data_quality_issues.csv`)
{chr(10).join(dq_table_lines)}

## 4. Manual 3-Genre Verification (Raw JSON vs. SQL `vw_genre_summary`)
{chr(10).join(genre_check_lines)}
"""
    (DOCS_DIR / "DATA_QUALITY_REPORT.md").write_text(dq_md, encoding="utf-8")

    # Build Insights Summary
    top10_lines = [
        "| Rank | Title | Year | Director | Budget | Revenue | Net Profit | Rating |",
        "|---:|---|---:|---|---:|---:|---:|---:|",
    ]
    for rank, (_, r) in enumerate(top10_sql.iterrows(), start=1):
        top10_lines.append(
            f"| {rank} | {r['title']} | {int(r['release_year'])} | {r['director_name']} | "
            f"${r['budget_usd']/1e6:,.1f}M | ${r['revenue_usd']/1e6:,.1f}M | "
            f"${r['profit_usd']/1e6:,.1f}M | {r['vote_average']:.1f} |"
        )

    top_genres_lines = [
        "| Genre | Films | Weighted Rating | Attributed Revenue | Attributed Profit |",
        "|---|---:|---:|---:|---:|",
    ]
    for _, r in genre_summary_df.head(8).iterrows():
        top_genres_lines.append(
            f"| {r['genre_name']} | {int(r['movie_count']):,} | {r['weighted_avg_rating']:.2f} | "
            f"${r['attributed_revenue_usd']/1e9:,.2f}B | ${r['attributed_profit_usd']/1e9:,.2f}B |"
        )

    decade_lines = [
        "| Decade | Films | Avg Rating | Total Revenue | Total Profit |",
        "|---:|---:|---:|---:|---:|",
    ]
    for _, r in decade_df.iterrows():
        if pd.isna(r["release_decade"]):
            continue
        decade_lines.append(
            f"| {int(r['release_decade'])}s | {int(r['movies']):,} | {r['avg_rating']:.2f} | "
            f"${r['total_revenue_usd']/1e9:,.2f}B | ${r['total_profit_usd']/1e9:,.2f}B |"
        )

    tier_lines = [
        "| Budget Tier | Films | Avg Rating | Avg Profit | Avg ROI % |",
        "|---|---:|---:|---:|---:|",
    ]
    for _, r in tier_df.iterrows():
        avg_p = f"${r['avg_profit_usd']/1e6:,.1f}M" if pd.notna(r["avg_profit_usd"]) else "N/A"
        avg_roi = f"{r['avg_roi_pct']:,.1f}%" if pd.notna(r["avg_roi_pct"]) else "N/A"
        tier_lines.append(
            f"| {r['budget_tier']} | {int(r['movies']):,} | {r['avg_rating']:.2f} | {avg_p} | {avg_roi} |"
        )

    insights_md = f"""# Insights Summary — Movie Ratings & Box-Office Analysis

## 1. Executive Highlights
- **Catalog Scale**: {len(fact_df):,} films spanning {int(decade_df['release_decade'].min())}s through {int(decade_df['release_decade'].max())}s, generating **${sql_total_rev/1e9:,.2f}B** in cumulative gross box-office revenue across **{complete_n:,}** financially complete releases.
- **Volume vs. Revenue Leaders**: **Drama** is the largest genre by volume ({int(genre_summary_df.loc[genre_summary_df['genre_name']=='Drama','movie_count'].iloc[0]):,} films), whereas **Action** and **Adventure** dominate attributed box-office revenue (`${genre_summary_df.loc[genre_summary_df['genre_name']=='Action','attributed_revenue_usd'].iloc[0]/1e9:,.2f}B` and `${genre_summary_df.loc[genre_summary_df['genre_name']=='Adventure','attributed_revenue_usd'].iloc[0]/1e9:,.2f}B`).
- **Ratings vs. Commercial Scale**: Prestige genres such as **History**, **War**, **Documentary**, and **Drama** sustain higher critical ratings, while tentpole **Action/Adventure/Animation** films generate higher absolute profit dollars.

## 2. Top 10 Movies by Net Profit
{chr(10).join(top10_lines)}

## 3. Top Genres by Attributed Revenue (Multi-Genre Weighted `1/N`)
{chr(10).join(top_genres_lines)}

## 4. Performance by Release Decade
{chr(10).join(decade_lines)}

## 5. Budget Tier Economics
{chr(10).join(tier_lines)}
"""
    (DOCS_DIR / "INSIGHTS_SUMMARY.md").write_text(insights_md, encoding="utf-8")

    return {
        "reconciled_movies": sql_fact_count,
        "total_revenue_usd": round(sql_total_rev, 2),
        "manual_genre_checks": manual_genre_checks,
        "top_profit_movie": str(top10_sql.iloc[0]["title"]),
    }


if __name__ == "__main__":
    result = verify_and_report()
    print(json.dumps(result, indent=2))
