import React, { useEffect, useMemo, useState } from "react";
import {
  loadDeletedPostsReport,
  totalInRange,
  peakDay,
  averagePerDay,
} from "./report.js";

function Stat({ label, value, testid }) {
  return (
    <div className="stat" data-testid={testid}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function BarChart({ data }) {
  const max = Math.max(1, ...data.map((d) => d.y));
  return (
    <div className="chart" role="img" aria-label="Deleted posts per day">
      {data.map((d) => (
        <div className="bar-col" key={d.x} title={`${d.x}: ${d.y}`}>
          <div
            className="bar"
            data-testid={`bar-${d.x}`}
            style={{ height: `${(d.y / max) * 160}px` }}
          />
          <div className="bar-x">{d.x.slice(5)}</div>
        </div>
      ))}
    </div>
  );
}

export default function DeletedPostsDashboard({ fetchImpl }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    loadDeletedPostsReport(fetchImpl)
      .then((r) => alive && setReport(r))
      .catch((e) => alive && setError(String(e)));
    return () => {
      alive = false;
    };
  }, [fetchImpl]);

  const derived = useMemo(() => {
    if (!report) return null;
    return {
      rangeTotal: totalInRange(report),
      peak: peakDay(report),
      avg: averagePerDay(report).toFixed(1),
    };
  }, [report]);

  if (error) return <div className="error">Failed to load: {error}</div>;
  if (!report) return <div className="loading">Loading report…</div>;

  return (
    <main className="dashboard">
      <header>
        <h1>{report.title}</h1>
        <p className="description">{report.description}</p>
      </header>

      <section className="stats">
        <Stat label="In selected range" value={derived.rangeTotal} testid="stat-range" />
        <Stat label="All-time total" value={report.total} testid="stat-total" />
        <Stat label="Previous 30 days" value={report.prev30Days} testid="stat-prev30" />
        <Stat label="Avg / day" value={derived.avg} testid="stat-avg" />
        <Stat
          label="Peak day"
          value={derived.peak ? `${derived.peak.y} (${derived.peak.x})` : "—"}
          testid="stat-peak"
        />
      </section>

      <BarChart data={report.data} />
    </main>
  );
}
