import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalyticsOverview } from "../types";
import { formatMoney } from "../utils/format";

interface AnalyticsViewProps {
  data: AnalyticsOverview;
}

export function AnalyticsView({ data }: AnalyticsViewProps) {
  const [attributionMode, setAttributionMode] = useState<"weighted" | "full">("weighted");

  const genreChartData = data.genres.slice(0, 12).map((g) => ({
    genre: g.genre_name,
    revenueB: Number(
      (
        (attributionMode === "weighted" ? g.attributed_revenue_usd : g.full_membership_revenue_usd) /
        1e9
      ).toFixed(2)
    ),
    rating: g.weighted_avg_rating,
    movies: g.movie_count,
  }));

  const decadeChartData = data.decades.map((d) => ({
    decade: `${d.decade}s`,
    revenueB: Number((d.total_revenue_usd / 1e9).toFixed(2)),
    avgRating: d.avg_rating,
    movies: d.movie_count,
  }));

  const { kpis } = data;
  const completenessPct = ((kpis.financially_complete_movies / kpis.total_movies) * 100).toFixed(1);

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Box-Office & Genre Analytics Studio</h1>
          <p className="section-subtitle">
            Reconciled against Oracle Star Schema & Python ETL · Multi-genre attribution & data-quality audit
          </p>
        </div>
        <div className="btn-row">
          <button
            className={`chip ${attributionMode === "weighted" ? "active" : ""}`}
            onClick={() => setAttributionMode("weighted")}
          >
            Proportional Attribution (1/N)
          </button>
          <button
            className={`chip ${attributionMode === "full" ? "active" : ""}`}
            onClick={() => setAttributionMode("full")}
          >
            Full Genre Membership
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="panel">
          <div className="kpi-label">Catalog Films</div>
          <div className="kpi-value">{kpis.total_movies.toLocaleString()}</div>
          <div className="kpi-note">{kpis.multi_genre_count.toLocaleString()} tagged with 2+ genres</div>
        </div>
        <div className="panel">
          <div className="kpi-label">Cumulative Gross Revenue</div>
          <div className="kpi-value" style={{ color: "var(--volt)" }}>
            {formatMoney(kpis.total_revenue_usd)}
          </div>
          <div className="kpi-note">Net Profit (complete films): {formatMoney(kpis.total_profit_usd)}</div>
        </div>
        <div className="panel">
          <div className="kpi-label">Vote-Weighted Avg Rating</div>
          <div className="kpi-value" style={{ color: "var(--cyan)" }}>
            ★ {kpis.weighted_avg_rating.toFixed(2)}
          </div>
          <div className="kpi-note">Unweighted mean: {kpis.unweighted_avg_rating.toFixed(2)} / 10</div>
        </div>
        <div className="panel">
          <div className="kpi-label">Financial Completeness</div>
          <div className="kpi-value" style={{ color: "var(--tally)" }}>
            {completenessPct}%
          </div>
          <div className="kpi-note">
            {kpis.missing_budget_count.toLocaleString()} no-budget · {kpis.zero_revenue_count.toLocaleString()} zero-rev
          </div>
        </div>
      </div>

      <div className="charts-grid">
        <div className="panel col-7">
          <div className="panel-head">
            <h3 className="panel-title">
              Top Genres by {attributionMode === "weighted" ? "Attributed" : "Full-Membership"} Revenue ($B)
            </h3>
            <span className="tag">
              {attributionMode === "weighted" ? "Sums to $395.1B" : "Non-additive across genres"}
            </span>
          </div>
          <div style={{ width: "100%", height: 340 }}>
            <ResponsiveContainer>
              <BarChart data={genreChartData} margin={{ top: 10, right: 16, left: 0, bottom: 32 }}>
                <CartesianGrid stroke="#2d2829" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="genre"
                  tick={{ fill: "#b0a8a0", fontSize: 11 }}
                  angle={-30}
                  textAnchor="end"
                  interval={0}
                />
                <YAxis tick={{ fill: "#b0a8a0", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#141213",
                    border: "1px solid #423a3b",
                    color: "#f5f2eb",
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="revenueB" name="Revenue ($B)" fill="#E63946" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel col-5">
          <div className="panel-head">
            <h3 className="panel-title">Decade Revenue ($B) & Mean Rating</h3>
            <span className="tag">1950s – 2010s</span>
          </div>
          <div style={{ width: "100%", height: 340 }}>
            <ResponsiveContainer>
              <ComposedChart data={decadeChartData} margin={{ top: 10, right: 16, left: 0, bottom: 16 }}>
                <CartesianGrid stroke="#2d2829" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="decade" tick={{ fill: "#b0a8a0", fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fill: "#b0a8a0", fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[5, 8]} tick={{ fill: "#E9B44C", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#141213",
                    border: "1px solid #423a3b",
                    color: "#f5f2eb",
                    fontSize: 12,
                  }}
                />
                <Bar yAxisId="left" dataKey="revenueB" name="Revenue ($B)" fill="#2d2829" radius={[2, 2, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgRating"
                  name="Avg Rating"
                  stroke="#E9B44C"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#E9B44C" }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel col-7">
          <div className="panel-head">
            <h3 className="panel-title">Budget Tier Economics</h3>
            <span className="tag">ROI excludes &lt;$10K budgets</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Budget Tier</th>
                  <th className="num">Films</th>
                  <th className="num">Complete</th>
                  <th className="num">Avg Rating</th>
                  <th className="num">Avg Profit</th>
                  <th className="num">Mean ROI</th>
                </tr>
              </thead>
              <tbody>
                {data.budget_tiers.map((tier) => (
                  <tr key={tier.budget_tier}>
                    <td style={{ color: "var(--text-primary)", fontWeight: 500 }}>{tier.budget_tier}</td>
                    <td className="num">{tier.movie_count.toLocaleString()}</td>
                    <td className="num">{tier.complete_count.toLocaleString()}</td>
                    <td className="num">{tier.avg_rating.toFixed(2)}</td>
                    <td className="num">{tier.avg_profit_usd != null ? formatMoney(tier.avg_profit_usd) : "—"}</td>
                    <td className="num">{tier.avg_roi_pct != null ? `${tier.avg_roi_pct.toFixed(1)}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel col-5">
          <div className="panel-head">
            <h3 className="panel-title">Data Quality Audit Log</h3>
            <span className="tag tag-warn">2,598 Issues Logged</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Issue Code</th>
                  <th>Severity</th>
                  <th className="num">Count</th>
                </tr>
              </thead>
              <tbody>
                {data.dq_breakdown.map((item) => (
                  <tr key={`${item.source_file}-${item.issue_code}`}>
                    <td className="mono" style={{ fontSize: 11 }}>{item.source_file}</td>
                    <td className="mono" style={{ fontSize: 11, color: "var(--text-primary)" }}>{item.issue_code}</td>
                    <td>
                      <span
                        className={`tag ${
                          item.severity === "HIGH" ? "tag-high" : item.severity === "MEDIUM" ? "tag-warn" : ""
                        }`}
                      >
                        {item.severity}
                      </span>
                    </td>
                    <td className="num">{item.issue_count.toLocaleString()}</td>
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
