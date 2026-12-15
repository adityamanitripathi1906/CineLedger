-- =============================================================================
-- Project 22: Movie Ratings and Box-Office Analysis
-- Oracle SQL DDL — Star Schema (Oracle 19c / 21c / 23ai Compatible)
-- =============================================================================

-- Drop existing tables cleanly in child-to-parent order
BEGIN EXECUTE IMMEDIATE 'DROP TABLE BRIDGE_MOVIE_GENRE CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN IF SQLCODE != -942 THEN RAISE; END IF; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE FACT_MOVIE_METRICS CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN IF SQLCODE != -942 THEN RAISE; END IF; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE DATA_QUALITY_LOG CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN IF SQLCODE != -942 THEN RAISE; END IF; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE DIM_MOVIE CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN IF SQLCODE != -942 THEN RAISE; END IF; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE DIM_GENRE CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN IF SQLCODE != -942 THEN RAISE; END IF; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE DIM_DATE CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN IF SQLCODE != -942 THEN RAISE; END IF; END;
/
BEGIN EXECUTE IMMEDIATE 'DROP TABLE DIM_DIRECTOR CASCADE CONSTRAINTS'; EXCEPTION WHEN OTHERS THEN IF SQLCODE != -942 THEN RAISE; END IF; END;
/

CREATE TABLE DIM_GENRE (
    genre_id    NUMBER(10)     PRIMARY KEY,
    genre_name  VARCHAR2(100)  NOT NULL UNIQUE
);

CREATE TABLE DIM_DIRECTOR (
    director_id    NUMBER(10)     PRIMARY KEY,
    director_name  VARCHAR2(255)  NOT NULL
);

CREATE TABLE DIM_DATE (
    date_key        NUMBER(8)     PRIMARY KEY,
    full_date       DATE          NULL,
    release_year    NUMBER(4)     NULL,
    release_decade  NUMBER(4)     NULL,
    release_quarter NUMBER(1)     NULL,
    release_month   NUMBER(2)     NULL,
    month_name      VARCHAR2(20)  NOT NULL
);

CREATE TABLE DIM_MOVIE (
    movie_id            NUMBER(12)      PRIMARY KEY,
    imdb_id             VARCHAR2(20)    NULL,
    title               VARCHAR2(500)   NOT NULL,
    original_title      VARCHAR2(500)   NULL,
    original_language   VARCHAR2(16)    NULL,
    tagline             VARCHAR2(1000)  NULL,
    overview            CLOB            NULL,
    poster_url          VARCHAR2(500)   NULL,
    homepage_url        VARCHAR2(500)   NULL,
    runtime_minutes     NUMBER(6, 1)    NULL,
    status              VARCHAR2(50)    NULL,
    production_company  VARCHAR2(255)   NULL,
    top_cast            VARCHAR2(1000)  NULL,
    keywords_summary    VARCHAR2(1000)  NULL
);

CREATE TABLE FACT_MOVIE_METRICS (
    movie_id                 NUMBER(12)     PRIMARY KEY,
    date_key                 NUMBER(8)      NOT NULL,
    director_id              NUMBER(10)     NOT NULL,
    budget_usd               NUMBER(18, 2)  DEFAULT 0 NOT NULL,
    revenue_usd              NUMBER(18, 2)  DEFAULT 0 NOT NULL,
    profit_usd               NUMBER(18, 2)  NULL,
    roi_pct                  NUMBER(14, 2)  NULL,
    vote_average             NUMBER(4, 2)   NOT NULL,
    vote_count               NUMBER(12)     NOT NULL,
    popularity_score         NUMBER(14, 4)  NOT NULL,
    genre_count              NUMBER(3)      NOT NULL,
    budget_tier              VARCHAR2(60)   NOT NULL,
    data_quality_flag        VARCHAR2(120)  NOT NULL,
    is_financially_complete  NUMBER(1)      NOT NULL CHECK (is_financially_complete IN (0, 1)),
    CONSTRAINT fk_fact_movie    FOREIGN KEY (movie_id)    REFERENCES DIM_MOVIE(movie_id),
    CONSTRAINT fk_fact_date     FOREIGN KEY (date_key)    REFERENCES DIM_DATE(date_key),
    CONSTRAINT fk_fact_director FOREIGN KEY (director_id) REFERENCES DIM_DIRECTOR(director_id)
);

CREATE TABLE BRIDGE_MOVIE_GENRE (
    movie_id      NUMBER(12)     NOT NULL,
    genre_id      NUMBER(10)     NOT NULL,
    genre_rank    NUMBER(3)      NOT NULL,
    genre_weight  NUMBER(12, 10) NOT NULL,
    CONSTRAINT pk_bridge_movie_genre PRIMARY KEY (movie_id, genre_id),
    CONSTRAINT fk_bridge_movie FOREIGN KEY (movie_id) REFERENCES DIM_MOVIE(movie_id),
    CONSTRAINT fk_bridge_genre FOREIGN KEY (genre_id) REFERENCES DIM_GENRE(genre_id)
);

CREATE TABLE DATA_QUALITY_LOG (
    source_file  VARCHAR2(100)  NOT NULL,
    movie_id     NUMBER(12)     NULL,
    title        VARCHAR2(255)  NULL,
    issue_code   VARCHAR2(60)   NOT NULL,
    severity     VARCHAR2(20)   NOT NULL,
    details      VARCHAR2(1000) NOT NULL
);

CREATE INDEX idx_fact_date_key    ON FACT_MOVIE_METRICS(date_key);
CREATE INDEX idx_fact_director    ON FACT_MOVIE_METRICS(director_id);
CREATE INDEX idx_fact_profit      ON FACT_MOVIE_METRICS(profit_usd DESC);
CREATE INDEX idx_bridge_genre_id  ON BRIDGE_MOVIE_GENRE(genre_id);
CREATE INDEX idx_dim_date_year    ON DIM_DATE(release_year, release_decade);
