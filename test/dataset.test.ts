import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { describe, expect, test } from "vitest"

import { SqliteDataset } from "../src/dataset/sqlite.js"

describe("SqliteDataset", () => {
  test("persists commits and file changes behind the dataset interface", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "github-telemetry-dataset-"))
    const dataset = await SqliteDataset.open(path.join(directory, "dataset.sqlite"))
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
    await dataset.addChanges([{
      commitSha: "a",
      path: "README.md",
      previousPath: null,
      status: "added",
      additions: 1,
      deletions: 0,
      hunks: [{ oldStart: 0, oldCount: 0, newStart: 1, newCount: 1, addedLines: ["hello"] }]
    }])
    await dataset.addPullRequests("owner/repo", [{
      number: 7,
      createdAt: "2026-01-01T00:00:00Z",
      closedAt: null,
      mergedAt: null,
      authorIsBot: false,
      comments: [{ createdAt: "2026-01-02T00:00:00Z", authorIsBot: true }]
    }])
    dataset.close()

    const reopened = await SqliteDataset.open(path.join(directory, "dataset.sqlite"))
    await expect(reopened.commits()).resolves.toHaveLength(1)
    await expect(reopened.changes()).resolves.toMatchObject([{ path: "README.md", commitSha: "a" }])
    await expect(reopened.pullRequests("owner/repo")).resolves.toMatchObject([{ number: 7, comments: [{ authorIsBot: true }] }])
    reopened.close()
    await rm(directory, { recursive: true })
  })
})
