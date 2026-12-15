import { useCallback, useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Film,
  LayoutGrid,
  List,
  Play,
  Search,
  Shuffle,
  Trophy,
  X,
} from "lucide-react";
import {
  fetchAnalyticsOverview,
  fetchDiary,
  fetchGenres,
  fetchMovies,
  fetchWatchlist,
  removeDiaryEntry,
  toggleWatchlist,
} from "./api";
import { AnalyticsView } from "./components/AnalyticsView";
import { BrandLogo } from "./components/BrandLogo";
import { DiaryWatchlistView } from "./components/DiaryWatchlistView";
import { LeaderboardsView } from "./components/LeaderboardsView";
import { MovieModal } from "./components/MovieModal";
import { PosterImage } from "./components/PosterImage";
import type {
  AnalyticsOverview,
  DiaryEntry,
  GenreMetric,
  MovieCard,
  WatchlistItem,
} from "./types";
import { formatMoney, formatRuntime } from "./utils/format";

type Tab = "discover" | "analytics" | "leaderboards" | "diary";
type ViewMode = "contact" | "ledger";

const DECADES = [2010, 2000, 1990, 1980, 1970, 1960];

export function App() {
  const [tab, setTab] = useState<Tab>("discover");
  const [viewMode, setViewMode] = useState<ViewMode>("contact");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState("All");
  const [selectedDecade, setSelectedDecade] = useState<number | null>(null);
  const [minRating, setMinRating] = useState(0);
  const [financiallyComplete, setFinanciallyComplete] = useState(false);
  const [sortBy, setSortBy] = useState("popularity");
  const [page, setPage] = useState(1);

  const [movies, setMovies] = useState<MovieCard[]>([]);
  const [totalMovies, setTotalMovies] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [spotlights, setSpotlights] = useState<MovieCard[]>([]);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [genres, setGenres] = useState<GenreMetric[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [diary, setDiary] = useState<DiaryEntry[]>([]);
  const [activeMovieId, setActiveMovieId] = useState<number | null>(null);
  const [loadingGrid, setLoadingGrid] = useState(true);
  const [scrollPct, setScrollPct] = useState(0);
  const [spinningShuffle, setSpinningShuffle] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setScrollPct(max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(searchInput);
      setPage(1);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (spotlights.length <= 1) return;
    const id = window.setInterval(() => {
      setSpotlightIndex((i) => (i + 1) % spotlights.length);
    }, 9000);
    return () => window.clearInterval(id);
  }, [spotlights.length]);

  const loadCatalog = useCallback(async () => {
    setLoadingGrid(true);
    try {
      const res = await fetchMovies({
        q: query,
        genre: selectedGenre,
        decade: selectedDecade,
        minRating,
        financiallyComplete,
        sort: sortBy,
        page,
        pageSize: 24,
      });
      setMovies(res.items);
      setTotalMovies(res.total);
      setTotalPages(res.total_pages);
    } finally {
      setLoadingGrid(false);
    }
  }, [query, selectedGenre, selectedDecade, minRating, financiallyComplete, sortBy, page]);

  const loadUserLists = useCallback(async () => {
    const [w, d] = await Promise.all([fetchWatchlist(), fetchDiary()]);
    setWatchlist(w);
    setDiary(d);
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    void (async () => {
      const [gList, overview, spotlightRes] = await Promise.all([
        fetchGenres(),
        fetchAnalyticsOverview(),
        fetchMovies({ sort: "profit", financiallyComplete: true, page: 1, pageSize: 5 }),
      ]);
      setGenres(gList);
      setAnalytics(overview);
      if (spotlightRes.items.length > 0) {
        setSpotlights(spotlightRes.items);
      }
      await loadUserLists();
    })();
  }, [loadUserLists]);

  const handleToggleWatchlist = async (movieId: number, title?: string) => {
    const res = await toggleWatchlist(movieId);
    setMovies((prev) =>
      prev.map((m) => (m.movie_id === movieId ? { ...m, in_watchlist: res.in_watchlist } : m))
    );
    setSpotlights((prev) =>
      prev.map((m) => (m.movie_id === movieId ? { ...m, in_watchlist: res.in_watchlist } : m))
    );
    if (title) {
      notify(res.in_watchlist ? `Saved "${title}" to Archive` : `Removed "${title}" from Archive`);
    }
    await loadUserLists();
  };

  const handleDeleteDiary = async (entryId: number) => {
    await removeDiaryEntry(entryId);
    notify("Removed diary log entry");
    await loadUserLists();
  };

  const handleShuffleReel = async () => {
    setSpinningShuffle(true);
    window.setTimeout(() => setSpinningShuffle(false), 600);
    const randomPage = Math.floor(Math.random() * 12) + 1;
    const pool = await fetchMovies({ sort: "rating", minRating: 6.8, page: randomPage, pageSize: 12 });
    if (pool.items.length > 0) {
      const pick = pool.items[Math.floor(Math.random() * pool.items.length)];
      setActiveMovieId(pick.movie_id);
      notify(`Booth Pick: ${pick.title} (${pick.release_year ?? "—"})`);
    }
  };

  const handleCardMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const frame = e.currentTarget.querySelector(".poster-frame") as HTMLElement | null;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    frame.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
    frame.style.setProperty("--ry", `${(x * 8).toFixed(2)}deg`);
  };

  const handleCardMouseLeave = (e: React.MouseEvent<HTMLElement>) => {
    const frame = e.currentTarget.querySelector(".poster-frame") as HTMLElement | null;
    if (!frame) return;
    frame.style.setProperty("--rx", "0deg");
    frame.style.setProperty("--ry", "0deg");
  };

  const spotlight = spotlights[spotlightIndex] ?? null;
  const showSpotlight =
    tab === "discover" &&
    !query &&
    selectedGenre === "All" &&
    selectedDecade === null &&
    minRating === 0 &&
    page === 1 &&
    spotlight;

  const tickerMovies = analytics?.top_profit_movies ?? [];
  const maxSpotlightRev = spotlight ? Math.max(spotlight.revenue_usd, spotlight.budget_usd, 1) : 1;

  return (
    <div className="app-shell">
      <aside className="left-rail">
        <div>
          <div onClick={() => setTab("discover")}>
            <BrandLogo />
          </div>

          <nav className="rail-nav" aria-label="Projection Room Navigation">
            <div className="rail-section-label">Screening Rooms</div>
            <button
              className={`rail-btn ${tab === "discover" ? "active" : ""}`}
              onClick={() => setTab("discover")}
            >
              <span className="rail-btn-left">
                <span className="rail-idx">01</span>
                <Film size={15} />
                <span>Contact Sheet</span>
              </span>
            </button>
            <button
              className={`rail-btn ${tab === "analytics" ? "active" : ""}`}
              onClick={() => setTab("analytics")}
            >
              <span className="rail-btn-left">
                <span className="rail-idx">02</span>
                <BarChart3 size={15} />
                <span>Ledger Lab</span>
              </span>
            </button>
            <button
              className={`rail-btn ${tab === "leaderboards" ? "active" : ""}`}
              onClick={() => setTab("leaderboards")}
            >
              <span className="rail-btn-left">
                <span className="rail-idx">03</span>
                <Trophy size={15} />
                <span>Rankings</span>
              </span>
            </button>
            <button
              className={`rail-btn ${tab === "diary" ? "active" : ""}`}
              onClick={() => setTab("diary")}
            >
              <span className="rail-btn-left">
                <span className="rail-idx">04</span>
                <BookOpen size={15} />
                <span>Archive Log</span>
              </span>
              <span className="rail-badge">{diary.length + watchlist.length}</span>
            </button>
          </nav>
        </div>

        <div className="rail-footer">
          <div className="booth-telemetry">
            <div className="telemetry-row">
              <span>BOOTH STATUS</span>
              <span style={{ color: "var(--volt)", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span className="tally-dot" /> LIVE
              </span>
            </div>
            <div className="telemetry-row">
              <span>CATALOG</span>
              <span>{analytics ? analytics.kpis.total_movies.toLocaleString() : "4,803"} REELS</span>
            </div>
            <div className="telemetry-row">
              <span>ACTIVE FILTER</span>
              <span style={{ color: "var(--cyan)" }}>{selectedGenre.toUpperCase()}</span>
            </div>
          </div>

          <button
            className={`btn-shuffle ${spinningShuffle ? "spinning" : ""}`}
            onClick={() => void handleShuffleReel()}
            title="Pick a random acclaimed film"
          >
            <Shuffle size={14} /> Spin Reel
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="masthead">
          <div className="masthead-inner">
            <div className="masthead-meta">
              <span className="edition-pill">EDITION 22</span>
              <span>TMDB + ORACLE STAR SCHEMA · {totalMovies.toLocaleString()} TITLES</span>
            </div>

            <div className="search-wrap">
              <Search size={14} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Search title, director, cast..."
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (tab !== "discover") setTab("discover");
                }}
              />
              {searchInput && (
                <button
                  className="search-clear"
                  onClick={() => setSearchInput("")}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {tickerMovies.length > 0 && (
            <div className="ticker-strip" aria-label="Box-office profit wire">
              <div className="ticker-label">
                <span className="tally-dot" /> Box-Office Wire
              </div>
              <div className="ticker-viewport">
                <div className="ticker-track">
                  {[...tickerMovies, ...tickerMovies].map((m, idx) => (
                    <button
                      key={`${m.movie_id}-${idx}`}
                      className="ticker-item"
                      onClick={() => setActiveMovieId(m.movie_id)}
                    >
                      <span style={{ color: "var(--text-muted)" }}>
                        #{String((idx % tickerMovies.length) + 1).padStart(2, "0")}
                      </span>
                      <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                        {m.title.toUpperCase()}
                      </span>
                      <span style={{ color: "var(--volt)" }}>+{formatMoney(m.profit_usd)}</span>
                      <span style={{ color: "var(--cyan)" }}>★ {m.vote_average.toFixed(1)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="scroll-progress-track">
            <div className="scroll-progress-fill" style={{ width: `${scrollPct}%` }} />
          </div>
        </header>

        <main className="stage-body">
          {tab === "discover" && (
            <div className="tab-stage">
              {showSpotlight && (
                <section key={spotlight.movie_id} className="projection-desk">
                  <div className="desk-left">
                    <div>
                      <div className="desk-top-bar">
                        <span className="desk-eyebrow">
                          Projection Desk · Profit Champion #{spotlightIndex + 1}
                        </span>
                        <div className="reel-tabs" aria-label="Spotlight reel switcher">
                          {spotlights.map((s, idx) => (
                            <button
                              key={s.movie_id}
                              className={`reel-tab ${idx === spotlightIndex ? "active" : ""}`}
                              onClick={() => setSpotlightIndex(idx)}
                            >
                              0{idx + 1}
                            </button>
                          ))}
                        </div>
                      </div>

                      <h1 className="desk-title">{spotlight.title}</h1>
                      <div className="desk-credits">
                        <span className="mono">{spotlight.release_year}</span>
                        <span>DIR. {spotlight.director_name.toUpperCase()}</span>
                        <span className="mono">{formatRuntime(spotlight.runtime_minutes)}</span>
                        <span className="mono" style={{ color: "var(--volt)", fontWeight: 700 }}>
                          ★ {spotlight.vote_average.toFixed(1)}
                        </span>
                      </div>
                      <p className="desk-overview">{spotlight.overview}</p>
                    </div>

                    <div className="btn-row">
                      <button
                        className="btn btn-primary"
                        onClick={() => setActiveMovieId(spotlight.movie_id)}
                      >
                        <Play size={14} /> Launch Booth Player
                      </button>
                      <button
                        className={`btn btn-tally ${spotlight.in_watchlist ? "active" : ""}`}
                        onClick={() => void handleToggleWatchlist(spotlight.movie_id, spotlight.title)}
                      >
                        <Bookmark size={14} />
                        {spotlight.in_watchlist ? "Saved in Archive" : "Save to Archive"}
                      </button>
                    </div>
                  </div>

                  <div className="desk-right">
                    <div
                      className="poster-frame"
                      style={{ cursor: "pointer" }}
                      onClick={() => setActiveMovieId(spotlight.movie_id)}
                    >
                      <PosterImage
                        src={spotlight.poster_url}
                        title={spotlight.title}
                        year={spotlight.release_year}
                        director={spotlight.director_name}
                        genreLabel={spotlight.genres_label}
                      />
                    </div>

                    <div className="ledger-bars">
                      <div className="mono" style={{ fontSize: 10, letterSpacing: "0.1em", color: "var(--text-muted)" }}>
                        P&L RATIO TELEMETRY
                      </div>
                      <div className="ledger-bar-item">
                        <label>
                          <span>BUDGET</span>
                          <strong>{formatMoney(spotlight.budget_usd)}</strong>
                        </label>
                        <div className="bar-track">
                          <div
                            className="bar-fill"
                            style={{
                              width: `${Math.max(4, (spotlight.budget_usd / maxSpotlightRev) * 100)}%`,
                              backgroundColor: "var(--tally)",
                            }}
                          />
                        </div>
                      </div>
                      <div className="ledger-bar-item">
                        <label>
                          <span>GROSS BOX OFFICE</span>
                          <strong>{formatMoney(spotlight.revenue_usd)}</strong>
                        </label>
                        <div className="bar-track">
                          <div
                            className="bar-fill"
                            style={{
                              width: "100%",
                              backgroundColor: "var(--cyan)",
                            }}
                          />
                        </div>
                      </div>
                      <div className="ledger-bar-item">
                        <label>
                          <span>NET PROFIT</span>
                          <strong style={{ color: "var(--volt)" }}>
                            {formatMoney(spotlight.profit_usd)}
                          </strong>
                        </label>
                        <div className="bar-track">
                          <div
                            className="bar-fill"
                            style={{
                              width: `${Math.max(4, ((spotlight.profit_usd ?? 0) / maxSpotlightRev) * 100)}%`,
                              backgroundColor: "var(--volt)",
                            }}
                          />
                        </div>
                      </div>
                      <div
                        className="mono"
                        style={{
                          marginTop: 4,
                          paddingTop: 8,
                          borderTop: "1px solid var(--border-hairline)",
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 12,
                        }}
                      >
                        <span style={{ color: "var(--text-muted)" }}>RETURN ON COST</span>
                        <span style={{ color: "var(--volt)", fontWeight: 700 }}>
                          {spotlight.roi_pct != null ? `${spotlight.roi_pct.toFixed(0)}%` : "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              <section className="filter-bar">
                <div className="genre-chips" role="group" aria-label="Genre filter">
                  <button
                    className={`chip ${selectedGenre === "All" ? "active" : ""}`}
                    onClick={() => {
                      setSelectedGenre("All");
                      setPage(1);
                    }}
                  >
                    <span>All Genres</span>
                    <span className="chip-count">{analytics?.kpis.total_movies ?? 4803}</span>
                  </button>
                  {genres.slice(0, 14).map((g) => (
                    <button
                      key={g.genre_id}
                      className={`chip ${selectedGenre === g.genre_name ? "active" : ""}`}
                      onClick={() => {
                        setSelectedGenre(g.genre_name);
                        setPage(1);
                      }}
                    >
                      <span>{g.genre_name}</span>
                      <span className="chip-count">{g.movie_count}</span>
                    </button>
                  ))}
                </div>

                <div className="controls-row">
                  <div className="controls-left">
                    <select
                      className="select-control"
                      aria-label="Filter by decade"
                      value={selectedDecade ?? ""}
                      onChange={(e) => {
                        setSelectedDecade(e.target.value ? Number(e.target.value) : null);
                        setPage(1);
                      }}
                    >
                      <option value="">All Decades</option>
                      {DECADES.map((d) => (
                        <option key={d} value={d}>
                          {d}s
                        </option>
                      ))}
                    </select>

                    <select
                      className="select-control"
                      aria-label="Filter by minimum rating"
                      value={minRating}
                      onChange={(e) => {
                        setMinRating(Number(e.target.value));
                        setPage(1);
                      }}
                    >
                      <option value={0}>Any Rating</option>
                      <option value={6.5}>Rated 6.5+</option>
                      <option value={7.5}>Rated 7.5+</option>
                      <option value={8.0}>Rated 8.0+ (Acclaimed)</option>
                    </select>

                    <select
                      className="select-control"
                      aria-label="Sort films"
                      value={sortBy}
                      onChange={(e) => {
                        setSortBy(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="popularity">Sort: Popularity</option>
                      <option value="profit">Sort: Highest Net Profit</option>
                      <option value="revenue">Sort: Gross Box Office</option>
                      <option value="rating">Sort: Top Rated</option>
                      <option value="roi">Sort: Highest ROI %</option>
                      <option value="newest">Sort: Release Year</option>
                    </select>

                    <label className="toggle-label">
                      <input
                        type="checkbox"
                        checked={financiallyComplete}
                        onChange={(e) => {
                          setFinanciallyComplete(e.target.checked);
                          setPage(1);
                        }}
                      />
                      Complete Financials Only
                    </label>
                  </div>

                  <div className="controls-right">
                    <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      {totalMovies.toLocaleString()} films · Pg {page}/{totalPages}
                    </span>
                    <div className="view-switch" role="group" aria-label="View layout mode">
                      <button
                        className={viewMode === "contact" ? "active" : ""}
                        onClick={() => setViewMode("contact")}
                        title="Contact Sheet Grid"
                      >
                        <LayoutGrid size={13} /> Sheet
                      </button>
                      <button
                        className={viewMode === "ledger" ? "active" : ""}
                        onClick={() => setViewMode("ledger")}
                        title="Editorial Ledger Rows"
                      >
                        <List size={13} /> Ledger
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {loadingGrid ? (
                <div style={{ padding: "56px 0", textAlign: "center", color: "var(--text-muted)" }}>
                  Loading 35mm contact sheet...
                </div>
              ) : movies.length === 0 ? (
                <div className="panel" style={{ textAlign: "center", padding: "48px 24px" }}>
                  <p style={{ margin: "0 0 12px", color: "var(--text-secondary)" }}>
                    No reels match your current filter selection.
                  </p>
                  <button
                    className="btn"
                    onClick={() => {
                      setSearchInput("");
                      setSelectedGenre("All");
                      setSelectedDecade(null);
                      setMinRating(0);
                      setFinanciallyComplete(false);
                      setPage(1);
                    }}
                  >
                    Reset Filters
                  </button>
                </div>
              ) : viewMode === "contact" ? (
                <div className="contact-grid">
                  {movies.map((movie, idx) => {
                    const frameCode = String((page - 1) * 24 + idx + 1).padStart(3, "0");
                    const profitPct =
                      movie.profit_usd && movie.revenue_usd > 0
                        ? Math.max(6, Math.min(100, (movie.profit_usd / movie.revenue_usd) * 100))
                        : 0;
                    return (
                      <article
                        key={`${movie.movie_id}-${page}-${selectedGenre}-${sortBy}`}
                        className="contact-card"
                        style={{ animationDelay: `${Math.min(idx, 18) * 22}ms` }}
                        onClick={() => setActiveMovieId(movie.movie_id)}
                        onMouseMove={handleCardMouseMove}
                        onMouseLeave={handleCardMouseLeave}
                      >
                        <div className="frame-stamp-row">
                          <span className="frame-num">FRM {frameCode}</span>
                          <span className="frame-rating">★ {movie.vote_average.toFixed(1)}</span>
                        </div>
                        <div className="poster-frame">
                          <PosterImage
                            src={movie.poster_url}
                            title={movie.title}
                            year={movie.release_year}
                            director={movie.director_name}
                            genreLabel={movie.genres_label}
                          />
                          <div className={`poster-overlay-actions ${movie.in_watchlist ? "pinned" : ""}`}>
                            <button
                              className={`icon-pill ${movie.in_watchlist ? "active" : ""}`}
                              title={movie.in_watchlist ? "Remove from Archive" : "Save to Archive"}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleToggleWatchlist(movie.movie_id, movie.title);
                              }}
                            >
                              <Bookmark size={13} />
                            </button>
                          </div>
                          <div className="poster-hover-drawer">
                            <div className="poster-hover-dir">Dir. {movie.director_name}</div>
                            <div className="poster-hover-genres">{movie.genres_label || "Cinema"}</div>
                          </div>
                        </div>
                        <div className="film-meta">
                          <div className="film-title" title={movie.title}>
                            {movie.title}
                          </div>
                          <div className="film-sub">
                            <span className="mono">{movie.release_year ?? "—"}</span>
                            <span
                              className="mono"
                              style={{
                                color:
                                  movie.profit_usd && movie.profit_usd > 0
                                    ? "var(--volt)"
                                    : "var(--text-muted)",
                              }}
                            >
                              {movie.profit_usd != null ? formatMoney(movie.profit_usd) : "Unreported"}
                            </span>
                          </div>
                          <div className="mini-profit-track">
                            <div
                              className="mini-profit-fill"
                              style={{
                                width: `${profitPct}%`,
                                backgroundColor:
                                  movie.profit_usd != null && movie.profit_usd < 0
                                    ? "var(--tally)"
                                    : "var(--cyan)",
                              }}
                            />
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="ledger-list">
                  {movies.map((movie, idx) => {
                    const frameCode = String((page - 1) * 24 + idx + 1).padStart(3, "0");
                    return (
                      <div
                        key={`${movie.movie_id}-row-${page}`}
                        className="ledger-row"
                        style={{ animationDelay: `${Math.min(idx, 18) * 16}ms` }}
                        onClick={() => setActiveMovieId(movie.movie_id)}
                      >
                        <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                          #{frameCode}
                        </span>
                        <div
                          style={{
                            width: 34,
                            height: 50,
                            borderRadius: 2,
                            overflow: "hidden",
                            border: "1px solid var(--border-hairline)",
                          }}
                        >
                          <PosterImage
                            src={movie.poster_url}
                            title={movie.title}
                            year={movie.release_year}
                            director={movie.director_name}
                          />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: 14 }}>
                            {movie.title}{" "}
                            <span className="mono" style={{ color: "var(--text-muted)", fontSize: 12 }}>
                              ({movie.release_year ?? "—"})
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                            {movie.genres_label || "Cinema"}
                          </div>
                        </div>
                        <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                          Dir. {movie.director_name}
                        </div>
                        <div className="num" style={{ fontSize: 12 }}>
                          {formatMoney(movie.revenue_usd)}
                        </div>
                        <div
                          className="num"
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color:
                              movie.profit_usd == null
                                ? "var(--text-muted)"
                                : movie.profit_usd >= 0
                                ? "var(--volt)"
                                : "var(--tally)",
                          }}
                        >
                          {movie.profit_usd != null ? formatMoney(movie.profit_usd) : "N/A"}
                        </div>
                        <div className="num" style={{ fontSize: 12, color: "var(--cyan)" }}>
                          ★ {movie.vote_average.toFixed(1)}
                        </div>
                        <button
                          className={`icon-pill ${movie.in_watchlist ? "active" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleWatchlist(movie.movie_id, movie.title);
                          }}
                          title="Save to Archive"
                        >
                          <Bookmark size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {!loadingGrid && movies.length > 0 && (
                <div className="pagination">
                  <button
                    className="btn"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Previous
                  </button>
                  <span className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    Page {page} / {totalPages}
                  </span>
                  <button
                    className="btn"
                    disabled={page >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === "analytics" && analytics && (
            <div className="tab-stage">
              <AnalyticsView data={analytics} />
            </div>
          )}
          {tab === "leaderboards" && analytics && (
            <div className="tab-stage">
              <LeaderboardsView data={analytics} onSelectMovie={(id) => setActiveMovieId(id)} />
            </div>
          )}
          {tab === "diary" && (
            <div className="tab-stage">
              <DiaryWatchlistView
                watchlist={watchlist}
                diary={diary}
                onSelectMovie={(id) => setActiveMovieId(id)}
                onRemoveWatchlist={(id) => void handleToggleWatchlist(id)}
                onDeleteDiary={(id) => void handleDeleteDiary(id)}
              />
            </div>
          )}
        </main>
      </div>

      {activeMovieId !== null && (
        <MovieModal
          movieId={activeMovieId}
          onClose={() => setActiveMovieId(null)}
          onNotify={notify}
          onDataChanged={() => {
            void loadCatalog();
            void loadUserLists();
          }}
        />
      )}

      {toastMsg && (
        <div className="toast" role="status">
          <CheckCircle2 size={16} color="#E9B44C" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}

export default App;
