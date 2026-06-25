// Sample payload mirroring the JSON shape returned by the Discourse admin
// Reports API for `Report.find("deleted_posts", ...)`. This is the contract the
// Angular dashboard renders against.
//
// The real API returns (abridged):
//   { report: { type, title, data: [{x: "YYYY-MM-DD", y: N}], total, prev30Days, ... } }

export interface ReportPoint {
  x: string;
  y: number;
}

export interface DeletedPostsReport {
  type: string;
  title: string;
  xaxis: string;
  yaxis: string;
  description: string;
  start_date: string;
  end_date: string;
  total: number;
  prev30Days: number;
  data: ReportPoint[];
}

export const sampleDeletedPostsReport: DeletedPostsReport = {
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

// Pure helpers (unit-tested directly).
export function totalInRange(report: DeletedPostsReport): number {
  return report.data.reduce((sum, point) => sum + point.y, 0);
}

export function peakDay(report: DeletedPostsReport): ReportPoint | null {
  if (!report.data.length) return null;
  return report.data.reduce((max, p) => (p.y > max.y ? p : max), report.data[0]);
}

export function averagePerDay(report: DeletedPostsReport): number {
  if (!report.data.length) return 0;
  return totalInRange(report) / report.data.length;
}

// Fetch wrapper pointed at the real endpoint; falls back to the sample payload
// when the API is unreachable (so the demo runs without a live Discourse).
export async function loadDeletedPostsReport(
  fetchImpl: typeof fetch = fetch,
): Promise<DeletedPostsReport> {
  try {
    const res = await fetchImpl("/admin/reports/deleted_posts.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return (json.report ?? json) as DeletedPostsReport;
  } catch {
    return sampleDeletedPostsReport;
  }
}
