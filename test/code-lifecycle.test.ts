import { describe, expect, test } from "vitest"

import { analyzeCodeLifecycle } from "../src/analysis/code-lifecycle.js"
import { MemoryDataset } from "../src/dataset/memory.js"

describe("analyzeCodeLifecycle", () => {
  test("summarizes change latency, survival, revision frequency, and cohorts", async () => {
    const dataset = new MemoryDataset()
    await dataset.addCommit({
      sha: "a",
      parents: [],
      authorName: "Test",
      authorEmail: "test@example.com",
      authoredAt: "2026-01-01T00:00:00Z",
      committedAt: "2026-01-01T00:00:00Z",
      subject: "introduce functions",
      body: ""
    })
    await dataset.addCommit({
      sha: "b",
      parents: ["a"],
      authorName: "Test",
      authorEmail: "test@example.com",
      authoredAt: "2026-01-04T00:00:00Z",
      committedAt: "2026-01-04T00:00:00Z",
      subject: "revise function",
      body: ""
    })
    await dataset.addCommit({
      sha: "c",
      parents: ["b"],
      authorName: "Test",
      authorEmail: "test@example.com",
      authoredAt: "2026-01-05T00:00:00Z",
      committedAt: "2026-01-05T00:00:00Z",
      subject: "revise function again",
      body: ""
    })
    await dataset.addChanges([
      {
        commitSha: "a",
        path: "src/parser/example.ts",
        previousPath: null,
        status: "added",
        additions: 3,
        deletions: 0,
        hunks: [],
        oldContent: null,
        newContent: "function stable() { return 1 }\nfunction revised() { return 1 }\n"
      },
      {
        commitSha: "a",
        path: "src/parser/value.ts",
        previousPath: null,
        status: "added",
        additions: 1,
        deletions: 0,
        hunks: [{ oldStart: 0, oldCount: 0, newStart: 1, newCount: 1, addedLines: ["const value = 1"] }],
        oldContent: null,
        newContent: "const value = 1\n"
      },
      {
        commitSha: "b",
        path: "src/parser/example.ts",
        previousPath: null,
        status: "modified",
        additions: 1,
        deletions: 1,
        hunks: [],
        oldContent: "function stable() { return 1 }\nfunction revised() { return 1 }\n",
        newContent: "function stable() { return 1 }\nfunction revised() { return 2 }\n"
      },
      {
        commitSha: "b",
        path: "src/parser/value.ts",
        previousPath: null,
        status: "modified",
        additions: 1,
        deletions: 1,
        hunks: [{ oldStart: 1, oldCount: 1, newStart: 1, newCount: 1, addedLines: ["const value = 2"] }],
        oldContent: "const value = 1\n",
        newContent: "const value = 2\n"
      },
      {
        commitSha: "c",
        path: "src/parser/example.ts",
        previousPath: null,
        status: "modified",
        additions: 1,
        deletions: 1,
        hunks: [],
        oldContent: "function stable() { return 1 }\nfunction revised() { return 2 }\n",
        newContent: "function stable() { return 1 }\nfunction revised() { return 3 }\n"
      }
    ])

    const result = await analyzeCodeLifecycle(dataset)
    expect(result.asOf).toBe("2026-01-05T00:00:00.000Z")
    expect(result.functions.overall).toMatchObject({
      population: 2,
      timeToFirstChangeDays: { count: 1, median: 3, p75: 3, p90: 3 },
      changedWithinDays: {
        "1": { eligible: 2, changed: 0, rate: 0 },
        "7": { eligible: 0, changed: 0, rate: null }
      },
      survivalDays: {
        "1": { eligible: 2, surviving: 2, rate: 1 },
        "7": { eligible: 0, surviving: 0, rate: null }
      },
      revisionCounts: { "0": 1, "1": 0, "2": 1, "3+": 0 },
      averageRevisions: 1
    })
    expect(result.functions.byIntroductionMonth).toMatchObject([
      { group: "2026-01", metrics: { population: 2 } }
    ])
    expect(result.functions.byDirectory).toMatchObject([
      { group: "src/parser", metrics: { population: 2 } }
    ])
    expect(result.lines.overall).toMatchObject({
      population: 2,
      timeToFirstChangeDays: { count: 1, median: 3 },
      revisionCounts: { "0": 1, "1": 1, "2": 0, "3+": 0 }
    })
  })
})
