import { describe, expect, test } from "vitest"

import { MemoryDataset } from "../src/dataset/memory.js"
import { analyzePullRequestFlow } from "../src/insights/pr-flow/analyze.js"
import { parsePullRequestFlowInsight } from "../src/insights/pr-flow/config.js"

describe("PR flow insight", () => {
  test("summarizes completed durations and open ages for the creation-date cohort", async () => {
    const dataset = new MemoryDataset()
    await dataset.addPullRequests("owner/repo", [
      { number: 1, createdAt: "2026-01-01T00:00:00Z", closedAt: "2026-01-03T00:00:00Z", mergedAt: null, authorIsBot: false, comments: [] },
      { number: 2, createdAt: "2026-01-02T00:00:00Z", closedAt: null, mergedAt: null, authorIsBot: false, comments: [] },
      { number: 3, createdAt: "2026-01-03T00:00:00Z", closedAt: "2026-02-01T00:00:00Z", mergedAt: null, authorIsBot: false, comments: [] },
      { number: 4, createdAt: "2025-12-31T23:59:59Z", closedAt: null, mergedAt: null, authorIsBot: false, comments: [] }
    ])
    const report = await analyzePullRequestFlow(
      dataset, "owner/repo", "2026-01-01", "2026-01-31", new Date("2026-02-10T00:00:00Z")
    )
    expect(report.cohortCount).toBe(3)
    expect(report.completed).toMatchObject({ count: 1, median: 2, p75: 2, p90: 2 })
    expect(report.openAtEnd).toMatchObject({ count: 2, ageDays: { count: 2, median: 29.5, p75: 29.75, p90: 29.9 } })
  })

  test("validates the insight config and requires dates", () => {
    expect(() => parsePullRequestFlowInsight({ type: "pr-flow", start: "2026-02-01", end: "2026-01-01" }, "insight"))
      .toThrow("start must not be after")
  })
})
