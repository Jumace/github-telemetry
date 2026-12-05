import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { DatabaseSync } from "node:sqlite"
import { describe, expect, test } from "vitest"

import { SqliteDataset } from "../src/dataset/sqlite.js"

describe("SqliteDataset", () => {
  test("persists commits and file changes behind the dataset interface", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-dataset-"))
    const dataset = await SqliteDataset.open(path.join(directory, "dataset.sqlite"), "owner/repo")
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

    const reopened = await SqliteDataset.open(path.join(directory, "dataset.sqlite"), "owner/repo")
    await expect(reopened.commits()).resolves.toHaveLength(1)
    await expect(reopened.changes()).resolves.toMatchObject([{ path: "README.md", commitSha: "a" }])
    await expect(reopened.pullRequests("https://github.com/OWNER/REPO.git")).resolves.toMatchObject([{ number: 7, comments: [{ authorIsBot: true }] }])
    reopened.close()
    await rm(directory, { recursive: true })
  })

  test("scopes commits with identical SHAs to distinct repositories", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-dataset-"))
    const databasePath = path.join(directory, "dataset.sqlite")
    const first = await SqliteDataset.open(databasePath, "owner/one")
    const second = await SqliteDataset.open(databasePath, "owner/two")
    const commit = {
      sha: "shared-sha",
      parents: [],
      authorName: "A",
      authorEmail: "a@example.com",
      authoredAt: "2026-01-01T00:00:00Z",
      committedAt: "2026-01-01T00:00:00Z",
      subject: "add",
      body: ""
    }
    await first.addCommit(commit)
    await second.addCommit({ ...commit, subject: "different repository" })
    await expect(first.commits()).resolves.toMatchObject([{ subject: "add" }])
    await expect(second.commits()).resolves.toMatchObject([{ subject: "different repository" }])
    expect(first.repositoryIdentities()).toEqual(["github.com/owner/one", "github.com/owner/two"])
    first.close()
    second.close()
    await rm(directory, { recursive: true })
  })

  test("writes a commit and its changes atomically", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-atomic-"))
    const dataset = await SqliteDataset.open(path.join(directory, "dataset.sqlite"), "owner/repo")
    const commit = {
      sha: "atomic-sha",
      parents: [],
      authorName: "A",
      authorEmail: "a@example.com",
      authoredAt: "2026-01-01T00:00:00Z",
      committedAt: "2026-01-01T00:00:00Z",
      subject: "atomic",
      body: ""
    }
    await expect(dataset.addCommitAndChanges!(commit, [{
      commitSha: "different-sha",
      path: "README.md",
      previousPath: null,
      status: "added",
      additions: 1,
      deletions: 0,
      hunks: []
    }])).rejects.toThrow()
    await expect(dataset.commits()).resolves.toEqual([])
    dataset.close()
    await rm(directory, { recursive: true })
  })

  test("migrates legacy data in place when repository identity is supplied", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-legacy-"))
    const databasePath = path.join(directory, "legacy.sqlite")
    const legacy = new DatabaseSync(databasePath)
    legacy.exec(`
      CREATE TABLE commits (
        sha TEXT PRIMARY KEY, parents TEXT NOT NULL, author_name TEXT NOT NULL,
        author_email TEXT NOT NULL, authored_at TEXT NOT NULL, committed_at TEXT NOT NULL,
        subject TEXT NOT NULL, body TEXT NOT NULL
      );
      CREATE TABLE file_changes (
        id INTEGER PRIMARY KEY AUTOINCREMENT, commit_sha TEXT NOT NULL REFERENCES commits(sha),
        path TEXT NOT NULL, previous_path TEXT, status TEXT NOT NULL, additions INTEGER NOT NULL,
        deletions INTEGER NOT NULL, hunks TEXT NOT NULL, old_content TEXT, new_content TEXT,
        UNIQUE(commit_sha, path)
      );
      CREATE TABLE pull_request_collections (
        repository TEXT PRIMARY KEY, pull_requests TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      INSERT INTO commits VALUES ('legacy-sha', '[]', 'A', 'a@example.com',
        '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z', 'legacy', '');
      INSERT INTO file_changes (commit_sha, path, status, additions, deletions, hunks)
        VALUES ('legacy-sha', 'README.md', 'added', 1, 0, '[]');
      INSERT INTO pull_request_collections VALUES ('owner/repo', '[]', '2026-01-01T00:00:00Z');
    `)
    legacy.close()

    await expect(SqliteDataset.open(databasePath)).rejects.toThrow("explicit repository")
    const migrated = await SqliteDataset.open(databasePath, "owner/repo")
    await expect(migrated.commits()).resolves.toMatchObject([{ sha: "legacy-sha" }])
    await expect(migrated.changes()).resolves.toMatchObject([{ path: "README.md", commitSha: "legacy-sha" }])
    await expect(migrated.pullRequests("https://github.com/OWNER/REPO.git")).resolves.toEqual([])
    expect(migrated.repositoryIdentities()).toEqual(["github.com/owner/repo"])
    migrated.close()
    await rm(directory, { recursive: true })
  })

  test("persists incomplete PR collection progress and marks completion after reconciliation", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-progress-"))
    const databasePath = path.join(directory, "dataset.sqlite")
    const dataset = await SqliteDataset.open(databasePath)
    const partial = [{
      number: 1,
      createdAt: "2026-01-01T00:00:00Z",
      closedAt: null,
      mergedAt: null,
      authorIsBot: false,
      comments: []
    }]
    await dataset.savePullRequestProgress("owner/repo", partial)
    expect(await dataset.pullRequestsComplete("owner/repo")).toBe(false)
    dataset.close()

    const reopened = await SqliteDataset.open(databasePath)
    expect(await reopened.pullRequests("owner/repo")).toHaveLength(1)
    expect(await reopened.pullRequestsComplete("owner/repo")).toBe(false)
    await reopened.addPullRequests("owner/repo", partial)
    expect(await reopened.pullRequestsComplete("owner/repo")).toBe(true)
    reopened.close()
    await rm(directory, { recursive: true })
  })
})
