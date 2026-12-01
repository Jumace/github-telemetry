import { execFile } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"

import { describe, expect, test } from "vitest"

import { collectGitRepository } from "../src/collection/git.js"
import { MemoryDataset } from "../src/dataset/memory.js"

const execFileAsync = promisify(execFile)

async function runGit(repositoryPath: string, args: string[]): Promise<void> {
  await execFileAsync("git", ["-C", repositoryPath, ...args])
}

describe("collectGitRepository", () => {
  test("collects commits and zero-context file hunks", async () => {
    const repositoryPath = await mkdtemp(path.join(os.tmpdir(), "github-telemetry-git-"))
    await runGit(repositoryPath, ["init", "-q"])
    await runGit(repositoryPath, ["config", "user.name", "Test User"])
    await runGit(repositoryPath, ["config", "user.email", "test@example.com"])
    await import("node:fs/promises").then(({ writeFile }) => writeFile(path.join(repositoryPath, "file.txt"), "one\n"))
    await runGit(repositoryPath, ["add", "."])
    await runGit(repositoryPath, ["commit", "-qm", "add file"])
    await import("node:fs/promises").then(({ writeFile }) => writeFile(path.join(repositoryPath, "file.txt"), "two\n"))
    await runGit(repositoryPath, ["commit", "-qam", "change file"])

    const dataset = new MemoryDataset()
    await expect(collectGitRepository(repositoryPath, dataset)).resolves.toMatchObject({ commits: 2, changes: 2 })
    await expect(collectGitRepository(repositoryPath, dataset)).resolves.toMatchObject({ commits: 0, changes: 0 })
    await expect(dataset.changes()).resolves.toMatchObject([
      { path: "file.txt", status: "added", additions: 1 },
      { path: "file.txt", status: "modified", additions: 1, deletions: 1 }
    ])
    await rm(repositoryPath, { recursive: true })
  })
})
