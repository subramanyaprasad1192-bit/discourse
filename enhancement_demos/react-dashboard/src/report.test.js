import { describe, it, expect } from "vitest";
import {
  sampleDeletedPostsReport,
  totalInRange,
  peakDay,
  averagePerDay,
  loadDeletedPostsReport,
} from "./report.js";

describe("deleted-posts report helpers", () => {
  it("sums the daily series for the selected range", () => {
    expect(totalInRange(sampleDeletedPostsReport)).toBe(41);
  });

  it("finds the peak day", () => {
    expect(peakDay(sampleDeletedPostsReport)).toEqual({ x: "2026-06-24", y: 11 });
  });

  it("returns null peak for empty data", () => {
    expect(peakDay({ data: [] })).toBeNull();
  });

  it("computes the average per day", () => {
    expect(averagePerDay(sampleDeletedPostsReport)).toBeCloseTo(41 / 7, 5);
  });

  it("returns 0 average for empty data", () => {
    expect(averagePerDay({ data: [] })).toBe(0);
  });

  it("loads from the API when the fetch succeeds", async () => {
    const apiReport = { ...sampleDeletedPostsReport, total: 999 };
    const fakeFetch = async () => ({ ok: true, json: async () => ({ report: apiReport }) });
    const r = await loadDeletedPostsReport(fakeFetch);
    expect(r.total).toBe(999);
  });

  it("falls back to the sample payload when the API fails", async () => {
    const fakeFetch = async () => {
      throw new Error("network down");
    };
    const r = await loadDeletedPostsReport(fakeFetch);
    expect(r).toBe(sampleDeletedPostsReport);
  });
});
