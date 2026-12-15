# Problem Statement & KPI Definitions — Movie Ratings and Box-Office Analysis (Project 22)

## 1. Business Problem Statement
Streaming platforms, film studios, and editorial curation teams need to understand how audience reception (ratings and vote engagement) relates to commercial performance (production budget, global box-office revenue, net profit, and return on investment) across genres and release eras.

Public movie datasets such as TMDB and IMDb exhibit real-world data-quality challenges that frequently distort naive analytics:
1. **Missing or zero production budgets** (`budget <= 0`), which break ROI divisions or artificially inflate profit if treated as `$0` cost.
2. **Missing or zero box-office revenue** (`revenue <= 0`), common for streaming originals, unreleased titles, or indie films without theatrical reporting.
3. **Multi-genre movie tagging** (e.g., *Avatar* is Action, Adventure, Fantasy, and Science Fiction), which causes double-counting of revenue and profit if naive `JOIN`s are summed directly without attribution weights.

This project builds an end-to-end **Star-Schema Data Warehouse** (Python ETL -> Oracle SQL -> Power BI) paired with a **Cinephile Dark-Themed Web Platform** (inspired by Letterboxd and Moctale) for film discovery, watchlist/diary logging, and interactive box-office & rating intelligence.

---

## 2. Core KPI Definitions

| KPI Name | Formula / Logic | Null / Edge-Case Rule | Target Scope |
|---|---|---|---|
| **Total Films** | `COUNT(DISTINCT movie_id)` | Excludes malformed/corrupt rows quarantined in `DATA_QUALITY_LOG` | Catalog-wide & per filter |
| **Weighted Average Rating** | `SUM(vote_average * vote_count) / SUM(vote_count)` | Excludes `vote_count = 0`; also reports unweighted `AVG(vote_average)` | Global, Genre, Decade |
| **Total Gross Revenue** | `SUM(revenue)` | Only films with `revenue > 0` contribute; `0` treated as unreported for revenue-valid subsets | Global, Year, Decade |
| **Net Profit** | `revenue - budget` | **Strictly** computed only when `budget > 0 AND revenue > 0` (`is_financially_complete = 1`) | Movie-level & Profit Rankings |
| **ROI (%)** | `((revenue - budget) / budget) * 100` | **Strictly** computed when `budget >= 10000` (guards against placeholder budgets like `$1` or `$0`) and `revenue > 0` | Movie-level & Genre medians |
| **Attributed Genre Revenue** | `SUM(revenue * genre_weight)` where `genre_weight = 1.0 / genre_count` | Prevents multi-genre double counting so `SUM(attributed_revenue)` across all genres equals `SUM(total_revenue)` | Additive Genre Revenue Charts |
| **Full-Membership Genre Avg Rating** | `AVG(vote_average)` across all films tagged with genre $G$ | Documented alongside weighted rating; non-additive across genres | Genre Quality Comparison |
| **Financial Completeness Rate** | `COUNT(is_financially_complete = 1) / COUNT(*)` | Tracks dataset health across decades and genres | Data Quality Audit |

---

## 3. Multi-Genre Handling Policy (Explicitly Documented)
Because each film can belong to $N \ge 1$ genres:
- **Non-Additive Metrics (Average Rating, Film Count per Genre, Median Profit):** Evaluated at full membership via `BRIDGE_MOVIE_GENRE`. A film tagged *Action + Sci-Fi* legitimately contributes its full rating to both Action and Sci-Fi averages.
- **Additive Metrics (Total Revenue, Total Profit, Total Budget by Genre):** Evaluated using **Proportional Attribution** (`genre_weight = 1.0 / genre_count`). A `$400M` film with 4 genres contributes `$100M` to each genre so the sum of all genre bars reconciles exactly to total platform box-office revenue.

Both metrics are exposed side-by-side in Oracle SQL views, Power BI measures, and the web analytics studio.
