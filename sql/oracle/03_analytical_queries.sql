-- =============================================================================
-- Project 22: Oracle Analytical Queries
-- Covers genre aggregates (weighted & unweighted), yearly trends, Top 10 profit,
-- budget-tier ROI, director rankings, and multi-genre co-occurrence.
-- =============================================================================

-- 1. Genre-Level Ratings & Revenue (Multi-Genre Attribution + Full Membership)
SELECT
    g.genre_name,
    COUNT(DISTINCT b.movie_id) AS movie_count,
    ROUND(AVG(f.vote_average), 3) AS unweighted_avg_rating,
    ROUND(SUM(f.vote_average * f.vote_count) / NULLIF(SUM(f.vote_count), 0), 3) AS weighted_avg_rating,
    ROUND(SUM(f.revenue_usd * b.genre_weight), 2) AS attributed_revenue_usd,
    ROUND(SUM(CASE WHEN f.is_financially_complete = 1 THEN f.profit_usd * b.genre_weight ELSE 0 END), 2) AS attributed_profit_usd,
    RANK() OVER (ORDER BY SUM(f.revenue_usd * b.genre_weight) DESC) AS revenue_rank
FROM DIM_GENRE g
JOIN BRIDGE_MOVIE_GENRE b ON g.genre_id = b.genre_id
JOIN FACT_MOVIE_METRICS f ON b.movie_id = f.movie_id
GROUP BY g.genre_name
ORDER BY attributed_revenue_usd DESC;

-- 2. Top 10 Movies by Net Profit (Excluding Missing Budget / Zero Revenue)
SELECT *
FROM (
    SELECT
        RANK() OVER (ORDER BY f.profit_usd DESC) AS profit_rank,
        m.movie_id,
        m.title,
        d.release_year,
        dir.director_name,
        f.budget_usd,
        f.revenue_usd,
        f.profit_usd,
        f.roi_pct,
        f.vote_average
    FROM FACT_MOVIE_METRICS f
    JOIN DIM_MOVIE m ON f.movie_id = m.movie_id
    JOIN DIM_DATE d ON f.date_key = d.date_key
    JOIN DIM_DIRECTOR dir ON f.director_id = dir.director_id
    WHERE f.is_financially_complete = 1
)
WHERE profit_rank <= 10;

-- 3. Release Decade & Yearly Box-Office / Rating Evolution
SELECT
    d.release_decade,
    d.release_year,
    COUNT(f.movie_id) AS film_count,
    ROUND(AVG(f.vote_average), 2) AS avg_rating,
    ROUND(SUM(f.revenue_usd), 2) AS gross_revenue_usd,
    ROUND(SUM(CASE WHEN f.is_financially_complete = 1 THEN f.profit_usd ELSE 0 END), 2) AS net_profit_usd
FROM FACT_MOVIE_METRICS f
JOIN DIM_DATE d ON f.date_key = d.date_key
WHERE d.release_year IS NOT NULL
GROUP BY d.release_decade, d.release_year
ORDER BY d.release_year DESC;

-- 4. Budget Tier Performance & Financial Completeness
SELECT
    budget_tier,
    COUNT(*) AS total_movies,
    SUM(is_financially_complete) AS complete_movies,
    ROUND(AVG(vote_average), 2) AS avg_rating,
    ROUND(AVG(CASE WHEN is_financially_complete = 1 THEN profit_usd END), 2) AS avg_profit_usd,
    ROUND(MEDIAN(roi_pct), 2) AS median_roi_pct
FROM FACT_MOVIE_METRICS
GROUP BY budget_tier
ORDER BY total_movies DESC;

-- 5. Top 15 Directors by Cumulative Net Profit (Minimum 3 Financially Complete Films)
SELECT *
FROM (
    SELECT
        dir.director_name,
        COUNT(*) AS complete_films,
        ROUND(AVG(f.vote_average), 2) AS avg_rating,
        ROUND(SUM(f.revenue_usd), 2) AS total_revenue_usd,
        ROUND(SUM(f.profit_usd), 2) AS total_profit_usd,
        DENSE_RANK() OVER (ORDER BY SUM(f.profit_usd) DESC) AS director_rank
    FROM FACT_MOVIE_METRICS f
    JOIN DIM_DIRECTOR dir ON f.director_id = dir.director_id
    WHERE f.is_financially_complete = 1
      AND dir.director_name <> 'Unknown'
    GROUP BY dir.director_name
    HAVING COUNT(*) >= 3
)
WHERE director_rank <= 15;

-- 6. Data Quality Audit Summary
SELECT
    issue_code,
    severity,
    COUNT(*) AS issue_count
FROM DATA_QUALITY_LOG
GROUP BY issue_code, severity
ORDER BY issue_count DESC;
