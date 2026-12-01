import { describe, expect, test } from "vitest"

import { trackLineLifetimes } from "../src/history/line-tracker.js"
import { MemoryDataset } from "../src/dataset/memory.js"

describe("analyzeLineLifetime", () => {
  test("reports when an introduced line is later changed and deleted", async () => {
    const dataset = new MemoryDataset()
    await dataset.addCommit({
      sha: "a",
      parents: [],
      authorName: "A",
      authorEmail: "a@example.com",
      authoredAt: "2026-01-01T00:00:00Z",
      committedAt: "2026-01-01T00:00:00Z",
      subject: "add",
      body: ""
    })
    await dataset.addCommit({
      sha: "b",
      parents: ["a"],
      authorName: "B",
      authorEmail: "b@example.com",
      authoredAt: "2026-01-03T00:00:00Z",
      committedAt: "2026-01-03T00:00:00Z",
      subject: "change",
      body: ""
    })
    await dataset.addCommit({
      sha: "c",
      parents: ["b"],
      authorName: "C",
      authorEmail: "c@example.com",
      authoredAt: "2026-01-05T00:00:00Z",
      committedAt: "2026-01-05T00:00:00Z",
      subject: "remove",
      body: ""
    })
    await dataset.addChanges([
      { commitSha: "a", path: "src/a.ts", previousPath: null, status: "added", additions: 1, deletions: 0, hunks: [{ oldStart: 0, oldCount: 0, newStart: 1, newCount: 1, addedLines: ["const value = 1"] }] },
      { commitSha: "b", path: "src/a.ts", previousPath: null, status: "modified", additions: 1, deletions: 1, hunks: [{ oldStart: 1, oldCount: 1, newStart: 1, newCount: 1, addedLines: ["const value = 2"] }] },
      { commitSha: "c", path: "src/a.ts", previousPath: null, status: "modified", additions: 0, deletions: 1, hunks: [{ oldStart: 1, oldCount: 1, newStart: 1, newCount: 0, addedLines: [] }] }
    ])

    await expect(trackLineLifetimes(dataset)).resolves.toMatchObject([
      {
        path: "src/a.ts",
        content: "const value = 1",
        introducedIn: "a",
        firstChangedIn: "b",
        deletedIn: "b"
      },
      {
        path: "src/a.ts",
        content: "const value = 2",
        introducedIn: "b",
        firstChangedIn: "c",
        deletedIn: "c"
      }
    ])
  })
})
