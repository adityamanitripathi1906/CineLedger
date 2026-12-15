import type {
  AnalyticsOverview,
  DiaryEntry,
  GenreMetric,
  MovieDetail,
  MovieListResponse,
  WatchlistItem,
} from "./types";

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function fetchMovies(params: {
  q?: string;
  genre?: string;
  decade?: number | null;
  minRating?: number;
  financiallyComplete?: boolean;
  sort?: string;
  page?: number;
  pageSize?: number;
}): Promise<MovieListResponse> {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.genre && params.genre !== "All") search.set("genre", params.genre);
  if (params.decade != null) search.set("decade", String(params.decade));
  if (params.minRating && params.minRating > 0) search.set("min_rating", String(params.minRating));
  if (params.financiallyComplete) search.set("financially_complete", "true");
  if (params.sort) search.set("sort", params.sort);
  search.set("page", String(params.page ?? 1));
  search.set("page_size", String(params.pageSize ?? 24));
  return fetchJson<MovieListResponse>(`/api/movies?${search.toString()}`);
}

export function fetchMovieDetail(movieId: number): Promise<MovieDetail> {
  return fetchJson<MovieDetail>(`/api/movies/${movieId}`);
}

export function fetchGenres(): Promise<GenreMetric[]> {
  return fetchJson<GenreMetric[]>("/api/genres");
}

export function fetchAnalyticsOverview(): Promise<AnalyticsOverview> {
  return fetchJson<AnalyticsOverview>("/api/analytics/overview");
}

export function fetchWatchlist(): Promise<WatchlistItem[]> {
  return fetchJson<WatchlistItem[]>("/api/watchlist");
}

export function toggleWatchlist(movieId: number): Promise<{ movie_id: number; in_watchlist: boolean }> {
  return fetchJson("/api/watchlist/toggle", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ movie_id: movieId }),
  });
}

export function fetchDiary(): Promise<DiaryEntry[]> {
  return fetchJson<DiaryEntry[]>("/api/diary");
}

export function createDiaryEntry(payload: {
  movie_id: number;
  user_rating: number;
  review_text: string;
}): Promise<DiaryEntry> {
  return fetchJson<DiaryEntry>("/api/diary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function removeDiaryEntry(entryId: number): Promise<{ deleted: number }> {
  return fetchJson(`/api/diary/${entryId}`, { method: "DELETE" });
}
