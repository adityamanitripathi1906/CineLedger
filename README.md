# CineLedger — Movie Ratings & Box-Office Analysis (Project 22)

An end-to-end **Sports & Entertainment Data Analytics + Cinephile Web Platform** combining **Python ETL**, **Oracle SQL Star Schema**, **Power BI (.pbip + DAX)**, and a **Letterboxd / Moctale-inspired matte dark web application** (FastAPI + React + TypeScript).

---

## Key Features & Deliverables
- **Automated Dataset Acquisition & Star-Schema ETL (`python/etl_pipeline.py`)**:
  - Merges `tmdb_5000_movies.csv` (4,803 films), `tmdb_5000_credits.csv`, `movies_metadata.csv` (45,466 audited rows), and `tmdb_9000_posters.csv` (modern TMDB poster URLs).
  - Resolves **4,601 / 4,803** movie posters, extracts directors & top cast, and builds a Kimball Star Schema (`DIM_MOVIE`, `DIM_GENRE`, `DIM_DATE`, `DIM_DIRECTOR`, `BRIDGE_MOVIE_GENRE`, `FACT_MOVIE_METRICS`, `DATA_QUALITY_LOG`).
- **Multi-Genre Attribution & Data-Quality Handling (`docs/DATA_QUALITY_REPORT.md`)**:
  - Audits **1,037** missing-budget films, **1,427** zero-revenue films, **40** placeholder micro-budgets (`<$10K`), and **3** corrupt shifted rows + **30** duplicate IDs in `movies_metadata.csv`.
  - Uses fractional bridge weights (`genre_weight = 1.0 / genre_count`) so additive genre revenue reconciles to `$395,097,847,444` (`$395.10B`).
- **Oracle SQL Warehouse Scripts (`sql/oracle/`)**:
  - `01_ddl_star_schema.sql` — Oracle 19c/21c/23ai DDL with constraints & indexes.
  - `02_sqlloader_fact.ctl` & `python/oracle_loader.py` — SQL*Loader & `oracledb` batch loader.
  - `03_analytical_queries.sql` & `04_views.sql` — Genre aggregates, `RANK()` Top 10 profit movies, decade trends, director rankings, and BI views (`VW_GENRE_SUMMARY`, `VW_TOP_PROFIT_MOVIES`, `VW_YEARLY_TRENDS`, `VW_STREAMING_CATALOG`).
- **Power BI Project (`powerbi/`)**:
  - `MovieAnalytics.pbip`, `MovieAnalytics.Dataset/model.bim` (Star Schema + 12 DAX measures + `Release Hierarchy`), `measures.dax`, `theme_cinephile_dark.json`, and `POWERBI_GUIDE.md`.
- **CineLedger Dark Web Platform (`web/`)**:
  - Matte dark editorial UI (`#14181C` canvas, `#1B2028` cards, flat `#00E054` / `#FF8000` / `#40BCF4` accents — zero gradients).
  - **Discover**: 2:3 poster grid, editorial spotlight, instant search, genre/decade/rating/sort filters, stream preview player, watchlist & diary logging persisted in SQLite.
  - **Analytics Studio**: Toggleable multi-genre attribution (`1/N` vs. Full Membership), decade trends, budget-tier economics, and live data-quality audit table.
  - **Leaderboards**: Top 10 movies by net profit and top directors.

---

## Quick Start

### 1. Run Python ETL & Acceptance Verification
```powershell
.\.venv\Scripts\python.exe python/etl_pipeline.py
.\.venv\Scripts\python.exe -m python.verify_acceptance
.\.venv\Scripts\python.exe sql/verify_sql_logic.py
```

### 2. Run Automated Test Suite
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

### 3. Launch the CineLedger Web App Locally
```powershell
.\.venv\Scripts\python.exe -m uvicorn web.backend.main:app --host 127.0.0.1 --port 8000
```
Then open `http://127.0.0.1:8000` in your browser.

### 4. Deploy to Vercel (Full-Stack Vite + FastAPI)
The repository includes [vercel.json](vercel.json), [api/index.py](api/index.py), [.vercelignore](.vercelignore), and lean runtime dependencies in [requirements.txt](requirements.txt) (offline ETL/PDF tools are separated into [requirements-dev.txt](requirements-dev.txt)):
- Import `https://github.com/adityamanitripathi1906/CineLedger` on Vercel (or run `npx vercel --prod`), and Vercel builds `web/frontend/dist` and serves `/api/*` via FastAPI with `/tmp` SQLite staging.

---

## Documentation
- [Problem Statement & KPI Definitions](docs/PROBLEM_STATEMENT_AND_KPIS.md)
- [ER & Star-Schema Architecture](docs/ER_STAR_SCHEMA.md)
- [Data Quality Report](docs/DATA_QUALITY_REPORT.md)
- [Insights Summary](docs/INSIGHTS_SUMMARY.md)
- [Power BI Setup Guide](powerbi/POWERBI_GUIDE.md)
- [EDA Notebook](notebooks/movie_ratings_boxoffice_eda.ipynb)
