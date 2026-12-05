import { execFileSync } from "node:child_process"
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { describe, expect, test } from "vitest"

import { MemoryDataset } from "../src/dataset/memory.js"
import { collectRemoteGitFromLocator, mirrorPathForDataset, remoteLocator } from "../src/collection/remote-git.js"

describe("remoteLocator", () => {
  test("uses credential-helper HTTPS for shorthand and preserves explicit SSH transport", () => {
    expect(remoteLocator("owner/repo")).toBe("https://github.com/owner/repo.git")
    expect(remoteLocator("git@github.com:owner/repo.git")).toBe("git@github.com:owner/repo.git")
  })

  test("rejects credentials embedded in configured repository URLs", () => {
    expect(() => remoteLocator("https://user:secret@example.test/team/repo.git")).toThrow("must not contain credentials")
    expect(() => remoteLocator("https://example.test/team/repo.git?token=secret")).toThrow("must not contain credentials")
  })
})

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" })
}

async function commitFile(cwd: string, file: string, contents: string, message: string): Promise<void> {
  await writeFile(path.join(cwd, file), contents)
  git(cwd, "add", file)
  git(cwd, "commit", "-m", message)
}

describe("collectRemoteGitFromLocator", () => {
  test("resolves advertised HEAD, fetches selected branches, and applies ancestry limits per branch", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-remote-git-"))
    const checkout = path.join(directory, "checkout")
    const remote = path.join(directory, "remote.git")
    await mkdir(checkout)
    try {
      git(checkout, "init", "-q", "-b", "main")
      git(checkout, "config", "user.name", "Test User")
      git(checkout, "config", "user.email", "test@example.com")
      await commitFile(checkout, "base.txt", "base\n", "base")
      git(checkout, "switch", "-q", "-c", "feature")
      await commitFile(checkout, "feature.txt", "feature\n", "feature")
      git(checkout, "switch", "-q", "main")
      await commitFile(checkout, "main.txt", "main\n", "main")
      git(directory, "clone", "-q", "--bare", checkout, remote)

      const dataset = new MemoryDataset()
      const datasetPath = path.join(directory, "group.sqlite")
      const locator = `file://${remote}`
      await collectRemoteGitFromLocator(datasetPath, "github.com/owner/repo", locator, dataset)
      expect((await dataset.commits()).map((commit) => commit.subject).sort()).toEqual(["base", "main"])

      await collectRemoteGitFromLocator(datasetPath, "github.com/owner/repo", locator, dataset, { branches: "all" })
      expect((await dataset.commits()).map((commit) => commit.subject).sort()).toEqual(["base", "feature", "main"])

      const limitedDataset = new MemoryDataset()
      await collectRemoteGitFromLocator(
        path.join(directory, "limited.sqlite"),
        "github.com/owner/repo",
        locator,
        limitedDataset,
        { branches: "all", limit: 1 }
      )
      expect((await limitedDataset.commits()).map((commit) => commit.subject).sort()).toEqual(["feature", "main"])

      git(remote, "symbolic-ref", "HEAD", "refs/heads/missing")
      const explicitBranchDataset = new MemoryDataset()
      await collectRemoteGitFromLocator(
        path.join(directory, "explicit.sqlite"),
        "github.com/owner/repo",
        locator,
        explicitBranchDataset,
        { branches: ["main"] }
      )
      expect((await explicitBranchDataset.commits()).map((commit) => commit.subject).sort()).toEqual(["base", "main"])

      expect(mirrorPathForDataset(datasetPath, "github.com/owner/repo"))
        .toContain(`${path.basename(datasetPath)}.repocrumbs-cache`)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  }, 30_000)

  test("fails rather than guessing when remote HEAD does not advertise a default branch", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-remote-head-"))
    const remote = path.join(directory, "empty.git")
    try {
      git(directory, "init", "-q", "--bare", remote)
      await expect(collectRemoteGitFromLocator(
        path.join(directory, "dataset.sqlite"),
        "github.com/owner/repo",
        `file://${remote}`,
        new MemoryDataset()
      )).rejects.toThrow("does not advertise a default branch")
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  }, 30_000)
})
