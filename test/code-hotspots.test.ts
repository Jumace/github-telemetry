import { describe, expect, test } from "vitest"

import { MemoryDataset } from "../src/dataset/memory.js"
import { analyzeCodeHotspots } from "../src/insights/code-hotspots/analyze.js"

describe("analyzeCodeHotspots", () => {
  test("ranks changed files and ancestor directories with churn totals", async () => {
    const dataset = new MemoryDataset()
    await dataset.addCommit({
      sha: "a", parents: [], authorName: "Test", authorEmail: "test@example.com",
      authoredAt: "2026-01-01T00:00:00Z", committedAt: "2026-01-01T00:00:00Z", subject: "change", body: ""
    })
    await dataset.addChanges([
      { commitSha: "a", path: "src/a.ts", previousPath: null, status: "added", additions: 4, deletions: 1, hunks: [] },
      { commitSha: "a", path: "src/a.ts", previousPath: null, status: "modified", additions: 2, deletions: 3, hunks: [] },
      { commitSha: "a", path: "README.md", previousPath: null, status: "modified", additions: 1, deletions: 0, hunks: [] }
    ])
    const report = await analyzeCodeHotspots(dataset, "owner/repo")
    expect(report).toMatchObject({
      repository: "owner/repo", commitCount: 1, fileChangeCount: 3, fileCount: 2,
      totalAdditions: 7, totalDeletions: 4, totalChurn: 11
    })
    expect(report.topFiles[0]).toMatchObject({ path: "src/a.ts", changes: 2, churn: 10 })
    expect(report.topDirectories[0]).toMatchObject({ path: "src", changes: 2, churn: 10 })
  })
})
