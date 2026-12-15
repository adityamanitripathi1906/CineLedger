-- =============================================================================
-- Project 22: SQL*Loader Control File for FACT_MOVIE_METRICS
-- Usage: sqlldr userid=movie_bi/password@XEPDB1 control=sql/oracle/02_sqlloader_fact.ctl
-- (Or use `python python/oracle_loader.py` to batch-load all 7 star-schema tables)
-- =============================================================================

OPTIONS (SKIP=1, DIRECT=TRUE, ERRORS=50)
LOAD DATA
CHARACTERSET UTF8
INFILE 'data/processed/fact_movie_metrics.csv'
TRUNCATE INTO TABLE FACT_MOVIE_METRICS
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
TRAILING NULLCOLS
(
    movie_id,
    date_key,
    director_id,
    budget_usd,
    revenue_usd,
    profit_usd,
    roi_pct,
    vote_average,
    vote_count,
    popularity_score,
    genre_count,
    budget_tier,
    data_quality_flag,
    is_financially_complete
)
