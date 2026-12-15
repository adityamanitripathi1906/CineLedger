# Data Quality Report — Project 22

## 1. Source Datasets & Reconciliation Summary
- **Primary Core**: `tmdb_5000_movies.csv` (4,803 rows) + `tmdb_5000_credits.csv` (4,803 rows)
- **Metadata & Audit Enrichment**: `movies_metadata.csv` (45,466 raw rows audited; 3 shifted/corrupt rows quarantined, 30 duplicate IDs removed)
- **Poster Enrichment**: `tmdb_9000_posters.csv` (9,837 modern poster records; **4,803 / 4,803** films resolved with poster URLs)
- **Total Raw Revenue vs. SQLite Fact Revenue**: `$395,097,847,444.00` vs. `$395,097,847,444.00` (Diff: `$0.00`)
- **Total Raw Revenue vs. Sum of Genre-Attributed Revenue**: `$395,097,847,444.00` vs. `$395,097,847,443.99` (Multi-genre attribution reconciles within `$0.01`)

## 2. Key Test Case Coverage
| Test Case | Observed Count | Handling Rule |
|---|---:|---|
| Missing / Zero Budget (`budget == 0`) | 1,037 | Flagged `NO_BUDGET`; `profit_usd` and `roi_pct` set to `NULL` (`is_financially_complete = 0`) |
| Placeholder Micro-Budget (`0 < budget < $10,000`) | 35 | Flagged `LOW_PLACEHOLDER_BUDGET`; excluded from ROI % to avoid distorted 100,000%+ spikes |
| Zero Box-Office Revenue (`revenue == 0`) | 1,427 | Flagged `NO_REVENUE`; excluded from profit, ROI, and revenue-valid averages |
| Multi-Genre Films (`genre_count > 1`) | 3,875 | Stored in `BRIDGE_MOVIE_GENRE` with `genre_weight = 1 / genre_count` for additive revenue |
| Financially Complete Films (`budget > 0 & revenue > 0`) | 3,229 | Eligible for profit ranking and studio P&L metrics |

## 3. Issue Log Breakdown (`data_quality_issues.csv`)
| Source Dataset | Issue Code | Severity | Count |
|---|---|---|---:|
| `movies_metadata.csv` | `DUPLICATE_MOVIE_ID` | MEDIUM | 30 |
| `movies_metadata.csv` | `CORRUPT_SHIFTED_ROW` | HIGH | 3 |
| `tmdb_5000_movies.csv` | `ZERO_REVENUE` | MEDIUM | 1,427 |
| `tmdb_5000_movies.csv` | `MISSING_BUDGET` | MEDIUM | 1,037 |
| `tmdb_5000_movies.csv` | `MISSING_OR_ZERO_RUNTIME` | LOW | 37 |
| `tmdb_5000_movies.csv` | `PLACEHOLDER_BUDGET` | LOW | 35 |
| `tmdb_5000_movies.csv` | `MISSING_GENRES` | LOW | 28 |
| `tmdb_5000_movies.csv` | `MISSING_RELEASE_DATE` | HIGH | 1 |

## 4. Manual 3-Genre Verification (Raw JSON vs. SQL `vw_genre_summary`)
| Genre | Movies | Avg Rating | Weighted Avg Rating | Attributed Revenue (USD) |
|---|---:|---:|---:|---:|
| Action | 1,154 | 5.990 | 6.643 | $53,132,249,161.50 |
| Drama | 2,297 | 6.389 | 7.074 | $49,183,052,489.62 |
| Comedy | 1,722 | 5.946 | 6.503 | $51,889,350,148.25 |
