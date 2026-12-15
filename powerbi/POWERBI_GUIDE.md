# Power BI Desktop Setup & `.pbip` Project Guide — Project 22

## 1. Included Power BI Assets
- `MovieAnalytics.pbip` — Power BI Project entry file (open directly in Power BI Desktop with `.pbip` preview enabled, or import the Star Schema CSVs into a new `.pbix`).
- `MovieAnalytics.Dataset/model.bim` — Complete Tabular Model (Star Schema tables, relationships, bidirectional bridge filter for `BRIDGE_MOVIE_GENRE`, Date hierarchy `Decade -> Year -> Month`, and all DAX measures).
- `MovieAnalytics.Report/report.json` — Report layout bound to `theme_cinephile_dark.json`.
- `measures.dax` — Standalone copy of all 12 DAX KPIs.
- `theme_cinephile_dark.json` — Matte dark editorial theme (`#14181C` canvas, `#1B2028` cards, `#2C3440` borders, flat `#00E054` / `#40BCF4` / `#FF8000` accents, zero gradients).

## 2. How to Open or Build `.pbix` in Power BI Desktop
1. Open **Power BI Desktop** (Windows).
2. Either:
   - **Option A (Recommended)**: File -> Open -> select `powerbi/MovieAnalytics.pbip` (ensure *Power BI Project (.pbip) save option* is enabled under *Options -> Preview features*), then update the `DataFolder` parameter to your local `data/processed` path and click **Refresh**.
   - **Option B (Manual `.pbix`)**: Get Data -> Text/CSV and load all 6 star-schema CSVs from `data/processed/`, verify relationships in Model View, import `theme_cinephile_dark.json` under *View -> Themes -> Browse for themes*, and paste the measures from `measures.dax`.

## 3. Recommended Slicers & Drill-Down Hierarchy
- **Slicers**:
  1. `dim_genre[genre_name]` (Genre multi-select)
  2. `dim_date[release_decade]` / `dim_date[release_year]` (Between / List slicer)
  3. `fact_movie_metrics[budget_tier]` (Indie / Mid-Budget / Studio Tentpole / Blockbuster)
  4. `dim_movie[original_language]`
- **Drill-Down Hierarchy**:
  - `Release Hierarchy`: `release_decade` -> `release_year` -> `title` (lets users drill from a decade bar into individual release years and top films).
