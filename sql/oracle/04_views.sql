-- =============================================================================
-- Project 22: Oracle Analytical Views for Power BI & BI Consumption
-- =============================================================================

CREATE OR REPLACE VIEW VW_GENRE_SUMMARY AS
SELECT
    g.genre_id,
    g.genre_name,
    COUNT(DISTINCT b.movie_id) AS movie_count,
    ROUND(AVG(f.vote_average), 3) AS avg_rating,
    ROUND(SUM(f.vote_average * f.vote_count) / NULLIF(SUM(f.vote_count), 0), 3) AS weighted_avg_rating,
    ROUND(SUM(f.revenue_usd * b.genre_weight), 2) AS attributed_revenue_usd,
    ROUND(SUM(CASE WHEN f.is_financially_complete = 1 THEN f.profit_usd * b.genre_weight ELSE 0 END), 2) AS attributed_profit_usd,
    ROUND(AVG(CASE WHEN f.revenue_usd > 0 THEN f.revenue_usd END), 2) AS avg_movie_revenue_usd,
    SUM(f.is_financially_complete) AS complete_financial_movies
FROM DIM_GENRE g
JOIN BRIDGE_MOVIE_GENRE b ON g.genre_id = b.genre_id
JOIN FACT_MOVIE_METRICS f ON b.movie_id = f.movie_id
GROUP BY g.genre_id, g.genre_name;

CREATE OR REPLACE VIEW VW_TOP_PROFIT_MOVIES AS
SELECT
    m.movie_id,
    m.title,
    d.release_year,
    d.release_decade,
    dir.director_name,
    f.budget_usd,
    f.revenue_usd,
    f.profit_usd,
    f.roi_pct,
    f.vote_average,
    f.vote_count,
    m.poster_url
FROM FACT_MOVIE_METRICS f
JOIN DIM_MOVIE m ON f.movie_id = m.movie_id
JOIN DIM_DATE d ON f.date_key = d.date_key
JOIN DIM_DIRECTOR dir ON f.director_id = dir.director_id
WHERE f.is_financially_complete = 1
ORDER BY f.profit_usd DESC;

CREATE OR REPLACE VIEW VW_YEARLY_TRENDS AS
SELECT
    d.release_year,
    d.release_decade,
    COUNT(f.movie_id) AS movie_count,
    ROUND(AVG(f.vote_average), 3) AS avg_rating,
    ROUND(SUM(f.revenue_usd), 2) AS total_revenue_usd,
    ROUND(SUM(CASE WHEN f.is_financially_complete = 1 THEN f.profit_usd ELSE 0 END), 2) AS total_profit_usd
FROM FACT_MOVIE_METRICS f
JOIN DIM_DATE d ON f.date_key = d.date_key
WHERE d.release_year IS NOT NULL
GROUP BY d.release_year, d.release_decade
ORDER BY d.release_year;

CREATE OR REPLACE VIEW VW_STREAMING_CATALOG AS
SELECT
    m.movie_id,
    m.imdb_id,
    m.title,
    m.tagline,
    m.overview,
    m.poster_url,
    m.runtime_minutes,
    m.original_language,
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
    f.is_financially_complete
FROM DIM_MOVIE m
JOIN FACT_MOVIE_METRICS f ON m.movie_id = f.movie_id
JOIN DIM_DATE d ON f.date_key = d.date_key
JOIN DIM_DIRECTOR dir ON f.director_id = dir.director_id;
