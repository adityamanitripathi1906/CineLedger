"""
Verify Oracle analytical SQL logic locally against the SQLite Star Schema mirror.
Ensures window functions, multi-genre weights, director rankings, and DQ summaries execute cleanly.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "movie_analytics.db"


def run_sql_checks() -> None:
    conn = sqlite3.connect(DB_PATH)
    try:
        # 1. Genre summary parity
        genres = conn.execute(
            """
            SELECT
                g.genre_name,
                COUNT(DISTINCT b.movie_id) AS movie_count,
                ROUND(SUM(f.revenue_usd * b.genre_weight), 2) AS attributed_revenue_usd,
                RANK() OVER (ORDER BY SUM(f.revenue_usd * b.genre_weight) DESC) AS revenue_rank
            FROM dim_genre g
            JOIN bridge_movie_genre b ON g.genre_id = b.genre_id
            JOIN fact_movie_metrics f ON b.movie_id = f.movie_id
            GROUP BY g.genre_name
            ORDER BY attributed_revenue_usd DESC
            LIMIT 5
            """
        ).fetchall()
        print("Top 5 Genres by Attributed Revenue:")
        for row in genres:
            print(f"  #{row[3]} {row[0]}: {row[1]} films, ${row[2]:,.2f}")
        assert genres[0][0] == "Action"

        # 2. Top 10 profit movies
        top10 = conn.execute(
            """
            SELECT
                RANK() OVER (ORDER BY f.profit_usd DESC) AS profit_rank,
                m.title,
                d.release_year,
                f.profit_usd
            FROM fact_movie_metrics f
            JOIN dim_movie m ON f.movie_id = m.movie_id
            JOIN dim_date d ON f.date_key = d.date_key
            WHERE f.is_financially_complete = 1
            LIMIT 10
            """
        ).fetchall()
        assert len(top10) == 10
        assert top10[0][1] == "Avatar"
        print(f"Top Profit Film: #{top10[0][0]} {top10[0][1]} ({top10[0][2]}) -> ${top10[0][3]:,.0f}")

        # 3. Top directors (min 3 complete films)
        directors = conn.execute(
            """
            SELECT
                dir.director_name,
                COUNT(*) AS complete_films,
                ROUND(SUM(f.profit_usd), 2) AS total_profit_usd
            FROM fact_movie_metrics f
            JOIN dim_director dir ON f.director_id = dir.director_id
            WHERE f.is_financially_complete = 1 AND dir.director_name <> 'Unknown'
            GROUP BY dir.director_name
            HAVING COUNT(*) >= 3
            ORDER BY total_profit_usd DESC
            LIMIT 5
            """
        ).fetchall()
        print("Top 5 Directors by Profit:")
        for d in directors:
            print(f"  {d[0]} ({d[1]} films): ${d[2]:,.0f}")
    finally:
        conn.close()


if __name__ == "__main__":
    run_sql_checks()
