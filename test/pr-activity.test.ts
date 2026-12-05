import { describe, expect, test } from "vitest"

import { analyzePullRequestActivity } from "../src/analysis/pr-activity.js"
import { MemoryDataset } from "../src/dataset/memory.js"

describe("analyzePullRequestActivity", () => {
  test("produces the existing daily PR and discussion metrics from local data", async () => {
    const dataset = new MemoryDataset()
    await dataset.addPullRequests("owner/repo", [{
      number: 12,
      createdAt: "2026-02-01T10:00:00Z",
      closedAt: null,
      mergedAt: null,
      authorIsBot: false,
      comments: [
        { createdAt: "2026-02-01T12:00:00Z", authorIsBot: false },
        { createdAt: "2026-02-02T12:00:00Z", authorIsBot: true }
      ]
    }])

    await expect(analyzePullRequestActivity(
      dataset,
      "owner/repo",
      "2026-02-01",
      "2026-02-02",
      new Date("2026-02-03T00:00:00Z")
    )).resolves.toMatchObject({
      repository: "owner/repo",
      points: [
        { date: "2026-02-01", created: 1, open: 1, comments: 1, newComments: 1 },
        { date: "2026-02-02", created: 0, open: 1, comments: 2, botComments: 1, newComments: 1, newBotComments: 1 }
      ]
    })
  })

  test("explains when GitHub facts have not been collected", async () => {
    await expect(analyzePullRequestActivity(new MemoryDataset(), "owner/repo", "2026-02-01", "2026-02-02"))
      .rejects.toThrow('Run "collect github" first')
  })

  test("reports zero activity for a completed collection with no pull requests", async () => {
    const dataset = new MemoryDataset()
    await dataset.addPullRequests("owner/repo", [])
    await expect(analyzePullRequestActivity(dataset, "owner/repo", "2026-02-01", "2026-02-01"))
      .resolves.toMatchObject({ points: [{ date: "2026-02-01", created: 0, open: 0 }] })
  })

  test("refuses to analyze persisted but incomplete collection progress", async () => {
    const dataset = new MemoryDataset()
    await dataset.savePullRequestProgress("owner/repo", [{
      number: 12,
      createdAt: "2026-02-01T10:00:00Z",
      closedAt: null,
      mergedAt: null,
      authorIsBot: false,
      comments: []
    }])
    await expect(analyzePullRequestActivity(dataset, "owner/repo", "2026-02-01", "2026-02-02"))
      .rejects.toThrow("collection for owner/repo is incomplete")
  })
})
