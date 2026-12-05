import { describe, expect, test } from "vitest"

import { MemoryDataset } from "../src/dataset/memory.js"
import { analyzeReviewFeedback } from "../src/insights/review-feedback/analyze.js"

describe("analyzeReviewFeedback", () => {
  test("measures first human review and approval for the PR creation cohort", async () => {
    const dataset = new MemoryDataset()
    await dataset.addPullRequests("owner/repo", [
      {
        number: 1, createdAt: "2026-01-01T00:00:00Z", closedAt: null, mergedAt: null,
        authorIsBot: false, authorLogin: "alice", comments: [],
        reviews: [
          { submittedAt: "2026-01-01T02:00:00Z", state: "COMMENTED", authorLogin: "dependabot[bot]", authorIsBot: true },
          { submittedAt: "2026-01-01T04:00:00Z", state: "COMMENTED", authorLogin: "alice", authorIsBot: false },
          { submittedAt: "2026-01-02T00:00:00Z", state: "CHANGES_REQUESTED", authorLogin: "bob", authorIsBot: false },
          { submittedAt: "2026-01-03T00:00:00Z", state: "APPROVED", authorLogin: "carol", authorIsBot: false }
        ]
      },
      {
        number: 2, createdAt: "2026-01-02T00:00:00Z", closedAt: null, mergedAt: null,
        authorIsBot: false, authorLogin: "dan", comments: [],
        reviews: [{ submittedAt: "2026-01-02T12:00:00Z", state: "APPROVED", authorLogin: "erin", authorIsBot: false }]
      },
      {
        number: 3, createdAt: "2026-01-03T00:00:00Z", closedAt: null, mergedAt: null,
        authorIsBot: false, authorLogin: "frank", comments: [], reviews: []
      },
      {
        number: 4, createdAt: "2025-12-31T23:59:59Z", closedAt: null, mergedAt: null,
        authorIsBot: false, authorLogin: "grace", comments: [],
        reviews: [{ submittedAt: "2026-01-01T01:00:00Z", state: "APPROVED", authorLogin: "heidi", authorIsBot: false }]
      }
    ])

    const report = await analyzeReviewFeedback(
      dataset, "owner/repo", "2026-01-01", "2026-01-31", new Date("2026-02-01T00:00:00Z")
    )
    expect(report.cohortCount).toBe(3)
    expect(report.firstHumanReview).toMatchObject({
      count: 2, median: 0.75, p75: 0.88, p90: 0.95, noReviewCount: 1
    })
    expect(report.firstHumanApproval).toMatchObject({
      count: 2, median: 1.25, p75: 1.63, p90: 1.85, noApprovalCount: 1
    })
  })
})
