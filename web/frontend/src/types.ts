export interface MovieCard {
  movie_id: number;
  imdb_id: string;
  title: string;
  tagline: string;
  overview: string;
  poster_url: string;
  runtime_minutes: number | null;
  original_language: string;
  production_company: string;
  top_cast: string;
  release_year: number | null;
  release_decade: number | null;
  director_name: string;
  budget_usd: number;
  revenue_usd: number;
  profit_usd: number | null;
  roi_pct: number | null;
  vote_average: number;
  vote_count: number;
  popularity_score: number;
  budget_tier: string;
  data_quality_flag: string;
  is_financially_complete: number;
  genres_label: string | null;
  in_watchlist: number | boolean;
}

export interface DiaryEntry {
  id: number;
  movie_id: number;
  user_rating: number;
  review_text: string;
  watched_on: string;
  title?: string;
  poster_url?: string;
  release_year?: number | null;
  director_name?: string;
  vote_average?: number;
}

export interface MovieDetail extends MovieCard {
  release_date: string | null;
  homepage_url: string;
  keywords_summary: string;
  genre_count: number;
  genres: string[];
  diary_entries: DiaryEntry[];
}

export interface MovieListResponse {
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  items: MovieCard[];
}

export interface GenreMetric {
  genre_id: number;
  genre_name: string;
  movie_count: number;
  avg_rating: number;
  weighted_avg_rating: number;
  attributed_revenue_usd: number;
  full_membership_revenue_usd: number;
  attributed_profit_usd: number;
  full_membership_profit_usd: number;
  complete_financial_movies: number;
}

export interface DecadeMetric {
  decade: number;
  movie_count: number;
  avg_rating: number;
  total_revenue_usd: number;
  total_profit_usd: number;
}

export interface YearlyMetric {
  release_year: number;
  release_decade: number;
  movie_count: number;
  avg_rating: number;
  total_revenue_usd: number;
  total_profit_usd: number;
}

export interface BudgetTierMetric {
  budget_tier: string;
  movie_count: number;
  complete_count: number;
  avg_rating: number;
  avg_profit_usd: number | null;
  avg_roi_pct: number | null;
}

export interface TopProfitMovie {
  movie_id: number;
  title: string;
  release_year: number;
  director_name: string;
  budget_usd: number;
  revenue_usd: number;
  profit_usd: number;
  roi_pct: number;
  vote_average: number;
  vote_count: number;
  poster_url: string;
}

export interface TopDirectorMetric {
  director_name: string;
  complete_films: number;
  avg_rating: number;
  total_revenue_usd: number;
  total_profit_usd: number;
}

export interface DQBreakdownItem {
  source_file: string;
  issue_code: string;
  severity: string;
  issue_count: number;
}

export interface AnalyticsOverview {
  kpis: {
    total_movies: number;
    financially_complete_movies: number;
    total_revenue_usd: number;
    total_profit_usd: number;
    unweighted_avg_rating: number;
    weighted_avg_rating: number;
    missing_budget_count: number;
    zero_revenue_count: number;
    multi_genre_count: number;
  };
  genres: GenreMetric[];
  decades: DecadeMetric[];
  yearly: YearlyMetric[];
  budget_tiers: BudgetTierMetric[];
  top_profit_movies: TopProfitMovie[];
  top_directors: TopDirectorMetric[];
  dq_breakdown: DQBreakdownItem[];
}

export interface WatchlistItem {
  added_at: string;
  movie_id: number;
  title: string;
  poster_url: string;
  runtime_minutes: number | null;
  release_year: number | null;
  director_name: string;
  vote_average: number;
  profit_usd: number | null;
  revenue_usd: number;
}
