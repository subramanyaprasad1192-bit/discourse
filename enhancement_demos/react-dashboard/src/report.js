// Sample payload mirroring the JSON shape returned by the Discourse admin
// Reports API for `Report.find("deleted_posts", ...)`. This is the contract the
// React and Angular dashboards render against.
//
// The real API returns (abridged):
//   { report: { type, title, data: [{x: "YYYY-MM-DD", y: N}], total, prev30Days, ... } }

export const sampleDeletedPostsReport = {
  type: "deleted_posts",
  title: "Deleted posts",
  xaxis: "Day",
  yaxis: "Number of deleted posts",
  description: "Number of posts deleted during this period.",
  start_date: "2026-05-26",
  end_date: "2026-06-25",
  total: 142,
  prev30Days: 38,
  data: [
    { x: "2026-06-19", y: 3 },
    { x: "2026-06-20", y: 7 },
    { x: "2026-06-21", y: 2 },
    { x: "2026-06-22", y: 9 },
    { x: "2026-06-23", y: 5 },
    { x: "2026-06-24", y: 11 },
    { x: "2026-06-25", y: 4 },
  ],
};

// Pure helpers shared by both dashboards (and unit-tested directly).
export function totalInRange(report) {
  return report.data.reduce((sum, point) => sum + point.y, 0);
}

export function peakDay(report) {
  if (!report.data.length) return null;
  return report.data.reduce((max, p) => (p.y > max.y ? p : max), report.data[0]);
}

export function averagePerDay(report) {
  if (!report.data.length) return 0;
  return totalInRange(report) / report.data.length;
}

// Fetch wrapper pointed at the real endpoint; falls back to the sample payload
// when the API is unreachable (so the demos run without a live Discourse).
export async function loadDeletedPostsReport(fetchImpl = fetch) {
  try {
    const res = await fetchImpl("/admin/reports/deleted_posts.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.report ?? json;
  } catch {
    return sampleDeletedPostsReport;
  }
}
