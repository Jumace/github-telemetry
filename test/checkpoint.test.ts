import { mkdtemp, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { describe, expect, test } from "vitest"

import { defaultCheckpointPath, readCheckpoint, writeCheckpoint } from "../src/checkpoint.js"
import type { PullRequest, PullRequestMetadata } from "../src/model.js"

describe("checkpoint", () => {
  test("round-trips progress and ignores a different report identity", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "github-telemetry-"))
    const checkpointPath = path.join(directory, "checkpoint.json")
    const metadata: PullRequestMetadata = {
      number: 1,
      createdAt: "2026-01-01T00:00:00Z",
      closedAt: null,
      mergedAt: null,
      authorIsBot: false
    }
    const completed: PullRequest = { ...metadata, comments: [] }

    await writeCheckpoint(checkpointPath, "owner/repo", "2026-01-01", "2026-01-02", [metadata], [completed])
    const checkpoint = await readCheckpoint(checkpointPath, "owner/repo", "2026-01-01", "2026-01-02")
    expect(checkpoint?.completed).toEqual([completed])
    expect(await readCheckpoint(checkpointPath, "owner/other", "2026-01-01", "2026-01-02")).toBeNull()
    expect(JSON.parse(await readFile(checkpointPath, "utf8")).updatedAt).toBeTypeOf("string")

    await rm(directory, { recursive: true })
  })

  test("creates a stable default path for a report", () => {
    expect(defaultCheckpointPath("owner/repo", "2026-01-01", "2026-01-02")).toContain(
      ".github-telemetry/github-telemetry_owner_repo_2026-01-01_2026-01-02.checkpoint.json"
    )
  })
})
