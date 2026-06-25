import { describe, it, expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import DeletedPostsDashboard from "./DeletedPostsDashboard.jsx";
import { sampleDeletedPostsReport } from "./report.js";

function fetchReturning(report) {
  return async () => ({ ok: true, json: async () => ({ report }) });
}

describe("<DeletedPostsDashboard />", () => {
  it("renders the report title and stats from the API", async () => {
    render(<DeletedPostsDashboard fetchImpl={fetchReturning(sampleDeletedPostsReport)} />);

    expect(await screen.findByText("Deleted posts")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("stat-total")).toHaveTextContent("142");
      expect(screen.getByTestId("stat-prev30")).toHaveTextContent("38");
      expect(screen.getByTestId("stat-range")).toHaveTextContent("41");
    });
  });

  it("renders one bar per day in the series", async () => {
    render(<DeletedPostsDashboard fetchImpl={fetchReturning(sampleDeletedPostsReport)} />);
    await screen.findByText("Deleted posts");
    for (const point of sampleDeletedPostsReport.data) {
      expect(screen.getByTestId(`bar-${point.x}`)).toBeInTheDocument();
    }
  });

  it("falls back to the sample payload when the API errors", async () => {
    const failing = async () => {
      throw new Error("offline");
    };
    render(<DeletedPostsDashboard fetchImpl={failing} />);
    expect(await screen.findByText("Deleted posts")).toBeInTheDocument();
  });
});
