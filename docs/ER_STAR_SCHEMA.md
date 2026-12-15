# Star Schema & Entity-Relationship Architecture

## 1. Star-Schema Design Overview
To support both **Oracle SQL analytical queries**, **Power BI slice-and-dice reporting**, and the **Cinephile Streaming & Analytics Web App**, the cleaned TMDB datasets (`tmdb_5000_movies.csv`, `tmdb_5000_credits.csv`, `movies_metadata.csv`) are modeled into a **Kimball Star Schema** with an explicit **Bridge Table** (`BRIDGE_MOVIE_GENRE`) to handle multi-valued genre tags cleanly without double-counting box-office revenue.

```mermaid
erDiagram
    DIM_MOVIE ||--|| FACT_MOVIE_METRICS : "1:1 measures"
    DIM_DATE ||--o{ FACT_MOVIE_METRICS : "release_date_key"
    DIM_DIRECTOR ||--o{ FACT_MOVIE_METRICS : "director_id"
    DIM_MOVIE ||--o{ BRIDGE_MOVIE_GENRE : "movie_id"
    DIM_GENRE ||--o{ BRIDGE_MOVIE_GENRE : "genre_id"

    DIM_MOVIE {
        NUMBER movie_id PK
        VARCHAR2 imdb_id
        VARCHAR2 title
        VARCHAR2 original_title
        VARCHAR2 original_language
        VARCHAR2 tagline
        CLOB overview
        VARCHAR2 poster_path
        VARCHAR2 backdrop_path
        NUMBER runtime_minutes
        VARCHAR2 status
        NUMBER is_adult
        VARCHAR2 homepage_url
        VARCHAR2 top_cast
        VARCHAR2 keywords_summary
    }

    DIM_DATE {
        NUMBER date_key PK "YYYYMMDD or -1 Unknown"
        DATE full_date
        NUMBER release_year
        NUMBER release_decade
        NUMBER release_quarter
        NUMBER release_month
        VARCHAR2 month_name
    }

    DIM_DIRECTOR {
        NUMBER director_id PK
        VARCHAR2 director_name
    }

    DIM_GENRE {
        NUMBER genre_id PK
        VARCHAR2 genre_name
    }

    BRIDGE_MOVIE_GENRE {
        NUMBER movie_id PK,FK
        NUMBER genre_id PK,FK
        NUMBER genre_rank "1 = primary genre"
        NUMBER genre_weight "1.0 / genre_count"
    }

    FACT_MOVIE_METRICS {
        NUMBER movie_id PK,FK
        NUMBER date_key FK
        NUMBER director_id FK
        NUMBER budget_usd
        NUMBER revenue_usd
        NUMBER profit_usd "NULL if budget or revenue missing"
        NUMBER roi_pct "NULL if budget < 10000 or revenue <= 0"
        NUMBER vote_average
        NUMBER vote_count
        NUMBER popularity_score
        NUMBER genre_count
        VARCHAR2 budget_tier
        VARCHAR2 data_quality_flag
        NUMBER is_financially_complete
    }
```

## 2. Key Design Decisions
1. **Separate `FACT_MOVIE_METRICS` & `DIM_MOVIE`**: Keeps numeric measures (`budget_usd`, `revenue_usd`, `profit_usd`, `roi_pct`, `vote_average`, `vote_count`) lean for fast Oracle aggregations and Power BI columnstore compression, while descriptive text (`overview`, `poster_path`, `top_cast`, `tagline`) stays in `DIM_MOVIE`.
2. **Weighted Bridge Table (`BRIDGE_MOVIE_GENRE`)**:
   - `genre_weight = 1.0 / genre_count` ensures `SUM(revenue_usd * genre_weight)` across all genres equals `SUM(revenue_usd)` across all films.
   - `genre_rank = 1` identifies the primary listed genre for single-genre rollups if needed.
3. **Unknown Date Surrogate (`date_key = -1`)**: Films with missing or malformed `release_date` map cleanly to `date_key = -1` (`release_year = NULL`) instead of failing foreign key constraints.
4. **Quarantined Audit Table (`DATA_QUALITY_LOG`)**: Records missing budget, zero revenue, corrupt/shifted CSV rows, duplicate IDs, and missing release dates with full traceability.
