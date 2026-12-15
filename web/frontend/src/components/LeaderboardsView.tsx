import type { AnalyticsOverview } from "../types";
import { formatMoney } from "../utils/format";
import { PosterImage } from "./PosterImage";

interface LeaderboardsViewProps {
  data: AnalyticsOverview;
  onSelectMovie: (movieId: number) => void;
}

export function LeaderboardsView({ data, onSelectMovie }: LeaderboardsViewProps) {
  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Box-Office & Director Leaderboards</h1>
          <p className="section-subtitle">
            Top 10 most profitable releases (excluding missing budget/revenue) and cumulative director box-office leaders
          </p>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 22 }}>
        <div className="panel-head">
          <h3 className="panel-title">Top 10 Movies by Net Profit</h3>
          <span className="tag tag-clean">Verified vs. SQL `VW_TOP_PROFIT_MOVIES`</span>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Film</th>
                <th>Director</th>
                <th className="num">Year</th>
                <th className="num">Budget</th>
                <th className="num">Revenue</th>
                <th className="num">Net Profit</th>
                <th className="num">ROI</th>
                <th className="num">Rating</th>
              </tr>
            </thead>
            <tbody>
              {data.top_profit_movies.map((m, idx) => (
                <tr key={m.movie_id} style={{ cursor: "pointer" }} onClick={() => onSelectMovie(m.movie_id)}>
                  <td className="mono" style={{ color: "var(--volt)", fontWeight: 700 }}>
                    {String(idx + 1).padStart(2, "0")}
                  </td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ width: 34, height: 50, flexShrink: 0, overflow: "hidden", borderRadius: 3, border: "1px solid var(--border-hairline)" }}>
                        <PosterImage src={m.poster_url} title={m.title} year={m.release_year} director={m.director_name} />
                      </div>
                      <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>{m.title}</span>
                    </div>
                  </td>
                  <td>{m.director_name}</td>
                  <td className="num">{m.release_year}</td>
                  <td className="num">{formatMoney(m.budget_usd)}</td>
                  <td className="num">{formatMoney(m.revenue_usd)}</td>
                  <td className="num" style={{ color: "var(--volt)", fontWeight: 600 }}>
                    {formatMoney(m.profit_usd)}
                  </td>
                  <td className="num">{m.roi_pct != null ? `${m.roi_pct.toFixed(0)}%` : "—"}</td>
                  <td className="num" style={{ color: "var(--cyan)" }}>★ {m.vote_average.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="charts-grid">
        <div className="panel col-7">
          <div className="panel-head">
            <h3 className="panel-title">Complete Genre Performance Matrix</h3>
            <span className="tag">Weighted 1/N Attribution</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Genre</th>
                  <th className="num">Films</th>
                  <th className="num">Avg Rating</th>
                  <th className="num">Weighted Rating</th>
                  <th className="num">Attributed Revenue</th>
                </tr>
              </thead>
              <tbody>
                {data.genres.map((g) => (
                  <tr key={g.genre_id}>
                    <td style={{ color: "var(--text-primary)", fontWeight: 500 }}>{g.genre_name}</td>
                    <td className="num">{g.movie_count.toLocaleString()}</td>
                    <td className="num">{g.avg_rating.toFixed(2)}</td>
                    <td className="num" style={{ color: "var(--cyan)" }}>{g.weighted_avg_rating.toFixed(2)}</td>
                    <td className="num" style={{ color: "var(--volt)" }}>{formatMoney(g.attributed_revenue_usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel col-5">
          <div className="panel-head">
            <h3 className="panel-title">Top Directors by Cumulative Profit</h3>
            <span className="tag">Min 3 Complete Films</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Director</th>
                  <th className="num">Films</th>
                  <th className="num">Avg Rating</th>
                  <th className="num">Total Profit</th>
                </tr>
              </thead>
              <tbody>
                {data.top_directors.map((d) => (
                  <tr key={d.director_name}>
                    <td style={{ color: "var(--text-primary)", fontWeight: 500 }}>{d.director_name}</td>
                    <td className="num">{d.complete_films}</td>
                    <td className="num">★ {d.avg_rating.toFixed(2)}</td>
                    <td className="num" style={{ color: "var(--volt)" }}>{formatMoney(d.total_profit_usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
