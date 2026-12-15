import { BookmarkX, Trash2 } from "lucide-react";
import type { DiaryEntry, WatchlistItem } from "../types";
import { PosterImage } from "./PosterImage";

interface DiaryWatchlistViewProps {
  watchlist: WatchlistItem[];
  diary: DiaryEntry[];
  onSelectMovie: (movieId: number) => void;
  onRemoveWatchlist: (movieId: number) => void;
  onDeleteDiary: (entryId: number) => void;
}

export function DiaryWatchlistView({
  watchlist,
  diary,
  onSelectMovie,
  onRemoveWatchlist,
  onDeleteDiary,
}: DiaryWatchlistViewProps) {
  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Film Diary & Watchlist</h1>
          <p className="section-subtitle">
            Personal cinephile watchlist and logged ratings persisted in SQLite
          </p>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 24 }}>
        <div className="panel-head">
          <h3 className="panel-title">Watchlist Queue ({watchlist.length})</h3>
        </div>
        {watchlist.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>
            No films queued yet. Hover over any poster in Discover or open a film to bookmark it.
          </p>
        ) : (
          <div className="contact-grid">
            {watchlist.map((item) => (
              <div key={item.movie_id} className="contact-card" onClick={() => onSelectMovie(item.movie_id)}>
                <div className="frame-stamp-row">
                  <span className="frame-num">{item.release_year ?? "ARCHIVE"}</span>
                  <span className="frame-rating">★ {item.vote_average.toFixed(1)}</span>
                </div>
                <div className="poster-frame">
                  <PosterImage
                    src={item.poster_url}
                    title={item.title}
                    year={item.release_year}
                    director={item.director_name}
                  />
                  <div className="poster-overlay-actions pinned">
                    <button
                      className="icon-pill active"
                      title="Remove from Archive"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveWatchlist(item.movie_id);
                      }}
                    >
                      <BookmarkX size={13} />
                    </button>
                  </div>
                </div>
                <div className="film-meta">
                  <div className="film-title">{item.title}</div>
                  <div className="film-sub">
                    <span>{item.director_name}</span>
                    <span className="mono">{item.release_year ?? "—"}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3 className="panel-title">Watched Diary ({diary.length})</h3>
        </div>
        {diary.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>
            No diary logs yet. Open any film card to log your star rating and review notes.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {diary.map((entry) => (
              <div
                key={entry.id}
                style={{
                  backgroundColor: "var(--bg-input)",
                  border: "1px solid var(--border-hairline)",
                  borderRadius: 4,
                  padding: "12px 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div
                  style={{ display: "flex", alignItems: "center", gap: 14, cursor: "pointer", flex: 1 }}
                  onClick={() => onSelectMovie(entry.movie_id)}
                >
                  <div style={{ width: 42, height: 62, flexShrink: 0, borderRadius: 3, overflow: "hidden", border: "1px solid var(--border-hairline)" }}>
                    <PosterImage
                      src={entry.poster_url ?? ""}
                      title={entry.title ?? "Film"}
                      year={entry.release_year}
                      director={entry.director_name}
                    />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, color: "var(--text-primary)", fontSize: 14 }}>
                      {entry.title}{" "}
                      <span className="mono" style={{ color: "var(--text-muted)", fontSize: 12 }}>
                        ({entry.release_year ?? "—"})
                      </span>
                    </div>
                    <div className="mono" style={{ fontSize: 12, color: "var(--volt)", marginTop: 3 }}>
                      Your Rating: ★ {entry.user_rating.toFixed(1)} · Watched {entry.watched_on}
                    </div>
                    {entry.review_text && (
                      <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 4 }}>
                        {entry.review_text}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  className="btn"
                  style={{ padding: "6px 9px" }}
                  onClick={() => onDeleteDiary(entry.id)}
                  aria-label="Delete diary log"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
