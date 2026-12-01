import { describe, expect, test } from "vitest"

import { trackFunctionLifetimes } from "../src/history/function-tracker.js"
import { MemoryDataset } from "../src/dataset/memory.js"

describe("analyzeFunctionLifetime", () => {
  test("tracks a TypeScript function through a body change and deletion", async () => {
    const dataset = new MemoryDataset()
    for (const [sha, parent, time] of [["a", [], "2026-01-01T00:00:00Z"], ["b", ["a"], "2026-01-03T00:00:00Z"], ["c", ["b"], "2026-01-05T00:00:00Z"]] as const) {
      await dataset.addCommit({
        sha,
        parents: parent,
        authorName: "Test",
        authorEmail: "test@example.com",
        authoredAt: time,
        committedAt: time,
        subject: sha,
        body: ""
      })
    }
    await dataset.addChanges([
      { commitSha: "a", path: "src/example.ts", previousPath: null, status: "added", additions: 3, deletions: 0, hunks: [], oldContent: null, newContent: "function greet() { return 'hello' }\n" },
      { commitSha: "b", path: "src/example.ts", previousPath: null, status: "modified", additions: 3, deletions: 3, hunks: [], oldContent: "function greet() { return 'hello' }\n", newContent: "function greet() { return 'goodbye' }\n" },
      { commitSha: "c", path: "src/example.ts", previousPath: null, status: "deleted", additions: 0, deletions: 3, hunks: [], oldContent: "function greet() { return 'goodbye' }\n", newContent: null }
    ])

    await expect(trackFunctionLifetimes(dataset)).resolves.toMatchObject([{
      path: "src/example.ts",
      name: "greet",
      kind: "function",
      introducedIn: "a",
      firstChangedIn: "b",
      deletedIn: "c"
    }])
  })
})
