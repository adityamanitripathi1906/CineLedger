import { useEffect, useState } from "react";
import { Bookmark, Disc, ExternalLink, Pause, Play, Star, Trash2, X } from "lucide-react";
import { createDiaryEntry, fetchMovieDetail, removeDiaryEntry, toggleWatchlist } from "../api";
import type { MovieDetail } from "../types";
import { formatMoney, formatRuntime } from "../utils/format";
import { PosterImage } from "./PosterImage";

interface MovieModalProps {
  movieId: number;
  onClose: () => void;
  onDataChanged: () => void;
  onNotify?: (msg: string) => void;
}

export function MovieModal({ movieId, onClose, onDataChanged, onNotify }: MovieModalProps) {
  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [showPlayer, setShowPlayer] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(18);
  const [rating, setRating] = useState(4.0);
  const [reviewText, setReviewText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const data = await fetchMovieDetail(movieId);
      setMovie(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
  }, [movieId]);

  useEffect(() => {
    if (!showPlayer || !isPlaying) return;
    const id = window.setInterval(() => {
      setProgress((prev) => (prev >= 100 ? 0 : prev + 1));
    }, 350);
    return () => window.clearInterval(id);
  }, [showPlayer, isPlaying]);

  const handleWatchlist = async () => {
    if (!movie) return;
    const res = await toggleWatchlist(movie.movie_id);
    setMovie({ ...movie, in_watchlist: res.in_watchlist });
    onNotify?.(res.in_watchlist ? `Bookmarked "${movie.title}" to Watchlist` : `Removed "${movie.title}" from Watchlist`);
    onDataChanged();
  };

  const handleSaveDiary = async () => {
    if (!movie || saving) return;
    setSaving(true);
    try {
      const created = await createDiaryEntry({
        movie_id: movie.movie_id,
        user_rating: rating,
        review_text: reviewText,
      });
      setMovie({ ...movie, diary_entries: [created, ...movie.diary_entries] });
      setReviewText("");
      onNotify?.(`Logged "${movie.title}" ★ ${rating.toFixed(1)} to Film Diary`);
      onDataChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (entryId: number) => {
    if (!movie) return;
    await removeDiaryEntry(entryId);
    setMovie({
      ...movie,
      diary_entries: movie.diary_entries.filter((e) => e.id !== entryId),
    });
    onDataChanged();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Close modal">
          <X size={16} />
        </button>

        {loading || !movie ? (
          <div style={{ padding: "48px 0", textAlign: "center", color: "var(--text-secondary)" }}>
            Loading film ledger...
          </div>
        ) : (
          <>
            <div className="modal-grid">
              <div>
                <div className="poster-frame">
                  <PosterImage
                    src={movie.poster_url}
                    title={movie.title}
                    year={movie.release_year}
                    director={movie.director_name}
                    genreLabel={movie.genres.join(" · ")}
                  />
                </div>
                <div className="btn-row" style={{ marginTop: 12 }}>
                  <button
                    className="btn btn-primary"
                    style={{ flex: 1, justifyContent: "center" }}
                    onClick={() => {
                      setShowPlayer((v) => !v);
                      setIsPlaying(true);
                    }}
                  >
                    <Play size={14} /> {showPlayer ? "Hide Stream" : "Stream Preview"}
                  </button>
                  <button
                    className={`btn btn-tally ${movie.in_watchlist ? "active" : ""}`}
                    onClick={() => void handleWatchlist()}
                    title="Toggle Archive"
                  >
                    <Bookmark size={14} />
                  </button>
                </div>
              </div>

              <div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                  {movie.genres.map((g) => (
                    <span key={g} className="tag" style={{ color: "var(--cyan)" }}>
                      {g}
                    </span>
                  ))}
                  <span
                    className={`tag ${
                      movie.data_quality_flag === "CLEAN" ? "tag-clean" : "tag-warn"
                    }`}
                  >
                    {movie.data_quality_flag}
                  </span>
                </div>

                <h2 className="spotlight-title" style={{ marginBottom: 4 }}>
                  {movie.title}
                </h2>
                {movie.tagline && (
                  <p style={{ margin: "0 0 10px", fontStyle: "italic", color: "var(--text-muted)", fontSize: 13 }}>
                    “{movie.tagline}”
                  </p>
                )}

                <div className="spotlight-meta">
                  <span className="mono">{movie.release_year ?? "Unknown Year"}</span>
                  <span>Dir. {movie.director_name}</span>
                  <span className="mono">{formatRuntime(movie.runtime_minutes)}</span>
                  <span className="mono" style={{ color: "var(--volt)" }}>
                    ★ {movie.vote_average.toFixed(1)} ({movie.vote_count.toLocaleString()} votes)
                  </span>
                  {movie.imdb_id && (
                    <a
                      href={`https://www.imdb.com/title/${movie.imdb_id}/`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: "var(--cyan)", display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none" }}
                    >
                      IMDb <ExternalLink size={12} />
                    </a>
                  )}
                </div>

                <p className="spotlight-overview">{movie.overview || "No synopsis available in archive."}</p>

                {movie.top_cast && (
                  <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 14 }}>
                    <strong style={{ color: "var(--text-secondary)" }}>Cast:</strong> {movie.top_cast}
                  </p>
                )}

                <div className="spotlight-metrics">
                  <div className="metric-pair">
                    <label>Budget</label>
                    <span>{formatMoney(movie.budget_usd)}</span>
                  </div>
                  <div className="metric-pair">
                    <label>Box-Office Gross</label>
                    <span>{formatMoney(movie.revenue_usd)}</span>
                  </div>
                  <div className="metric-pair">
                    <label>Net Profit</label>
                    <span
                      style={{
                        color:
                          movie.profit_usd == null
                            ? "var(--text-muted)"
                            : movie.profit_usd >= 0
                            ? "var(--volt)"
                            : "var(--tally)",
                      }}
                    >
                      {movie.profit_usd == null ? "N/A" : formatMoney(movie.profit_usd)}
                    </span>
                  </div>
                  <div className="metric-pair">
                    <label>ROI</label>
                    <span>{movie.roi_pct != null ? `${movie.roi_pct.toFixed(0)}%` : "N/A"}</span>
                  </div>
                  <div className="metric-pair">
                    <label>Tier</label>
                    <span style={{ fontSize: 13 }}>{movie.budget_tier}</span>
                  </div>
                </div>
              </div>
            </div>

            {showPlayer && (
              <div className="stream-player">
                <div className="stream-stage">
                  <div className="reel-deck" aria-hidden="true">
                    <div className={`film-reel ${isPlaying ? "spinning" : ""}`}>
                      <Disc size={22} />
                    </div>
                    <div className="eq-bars">
                      <span className={`eq-bar ${isPlaying ? "active" : ""}`} />
                      <span className={`eq-bar ${isPlaying ? "active" : ""}`} />
                      <span className={`eq-bar ${isPlaying ? "active" : ""}`} />
                      <span className={`eq-bar ${isPlaying ? "active" : ""}`} />
                      <span className={`eq-bar ${isPlaying ? "active" : ""}`} />
                    </div>
                    <div className={`film-reel ${isPlaying ? "spinning" : ""}`}>
                      <Disc size={22} />
                    </div>
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: "var(--volt)", marginBottom: 8 }}>
                    CINELEDGER STREAMING PREVIEW · 1080P ARCHIVAL MASTER
                  </div>
                  <h3 className="serif" style={{ margin: "0 0 6px", fontSize: 22 }}>
                    {movie.title} ({movie.release_year ?? "—"})
                  </h3>
                  <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--text-secondary)", maxWidth: 520 }}>
                    {movie.tagline || "Official theatrical preview & metadata stream. Open trailer search externally if desired."}
                  </p>
                  <div className="btn-row">
                    <button className="btn btn-primary" onClick={() => setIsPlaying((p) => !p)}>
                      {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                      {isPlaying ? "Pause Reel" : "Resume Reel"}
                    </button>
                    <a
                      className="btn"
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                        `${movie.title} ${movie.release_year ?? ""} official trailer`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ textDecoration: "none" }}
                    >
                      Watch Trailer on YouTube <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    {isPlaying ? "PLAYING" : "PAUSED"}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={progress}
                    onChange={(e) => setProgress(Number(e.target.value))}
                    style={{ flex: 1, accentColor: "#E63946" }}
                  />
                  <span className="mono" style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                    {progress}%
                  </span>
                </div>
              </div>
            )}

            <div style={{ marginTop: 24, paddingTop: 18, borderTop: "1px solid var(--border-hairline)" }}>
              <div className="panel-head">
                <h4 className="panel-title">Log Film to Diary</h4>
                <div className="star-row">
                  {[1, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`star-btn ${rating === val ? "selected" : ""}`}
                      onClick={() => setRating(val)}
                    >
                      ★ {val}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                className="textarea-control"
                placeholder="Write a concise review note for your film diary..."
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
              />
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
                <button className="btn btn-primary" disabled={saving} onClick={() => void handleSaveDiary()}>
                  <Star size={14} /> {saving ? "Saving..." : "Log Watch"}
                </button>
              </div>

              {movie.diary_entries.length > 0 && (
                <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                  {movie.diary_entries.map((entry) => (
                    <div
                      key={entry.id}
                      style={{
                        backgroundColor: "var(--bg-input)",
                        border: "1px solid var(--border-hairline)",
                        borderRadius: 4,
                        padding: "10px 12px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <div>
                        <div className="mono" style={{ fontSize: 12, color: "var(--volt)" }}>
                          ★ {entry.user_rating.toFixed(1)} · Logged {entry.watched_on}
                        </div>
                        {entry.review_text && (
                          <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 4 }}>
                            {entry.review_text}
                          </div>
                        )}
                      </div>
                      <button
                        className="btn"
                        style={{ padding: "5px 8px" }}
                        onClick={() => void handleDeleteEntry(entry.id)}
                        aria-label="Delete entry"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
