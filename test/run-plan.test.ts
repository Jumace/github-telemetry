import { describe, expect, test, vi } from "vitest"

import type { RepoCrumbsConfig } from "../src/config.js"
import { MemoryDataset } from "../src/dataset/memory.js"
import type { Dataset } from "../src/domain/history.js"
import { runPlan } from "../src/run-plan.js"

describe("runPlan", () => {
  test("collects only the requested sources and emits one report bundle", async () => {
    const dataset = Object.assign(new MemoryDataset(), { close: vi.fn() })
    const collectGit = vi.fn(async () => ({ commits: 1 }))
    const fetchPullRequests = vi.fn(async () => [])
    const analyzeCode = vi.fn(async () => ({ population: 4 }))
    const analyzePullRequests = vi.fn(async () => ({ points: [] }))
    const analyzeCombinedPullRequests = vi.fn(async () => ({ points: [] }))
    const config: RepoCrumbsConfig = {
      configPath: "/tmp/.repocrumbs.jsonc",
      repositories: ["owner/repo"],
      dataset: "/tmp/dataset.sqlite",
      insights: [
        { type: "code-lifecycle" },
        { type: "pr-activity", start: "2026-01-01", end: "2026-01-31", combine: true }
      ]
    }

    const result = await runPlan(config, {}, {
      openDataset: vi.fn(async () => dataset as Dataset & { close(): void }),
      collectGit,
      fetchPullRequests,
      analyzeCode,
      analyzePullRequests,
      analyzeCombinedPullRequests
    })

    expect(collectGit).toHaveBeenCalledOnce()
    expect(fetchPullRequests).toHaveBeenCalledWith("owner/repo", [], expect.any(Function))
    expect(analyzeCode).toHaveBeenCalledOnce()
    expect(analyzePullRequests).toHaveBeenCalledWith(dataset, "owner/repo", "2026-01-01", "2026-01-31")
    expect(result.insights["code-lifecycle"].repositories).toEqual([
      { repository: "github.com/owner/repo", result: { population: 4 } }
    ])
    expect(result.insights["pr-activity"].combined).toEqual({
      repositories: ["github.com/owner/repo"],
      excluded: [],
      result: { points: [] }
    })
    expect(dataset.close).toHaveBeenCalledOnce()
  })

  test("rejects group code-lifecycle analysis until repository-scoped Git collection is available", async () => {
    const config: RepoCrumbsConfig = {
      configPath: "/tmp/.repocrumbs.jsonc",
      repositories: ["owner/one", "owner/two"],
      dataset: "/tmp/dataset.sqlite",
      insights: [{ type: "code-lifecycle" }]
    }
    await expect(runPlan(config, {}, {
      openDataset: vi.fn(),
      collectGit: vi.fn(),
      fetchPullRequests: vi.fn(),
      analyzeCode: vi.fn(),
      analyzePullRequests: vi.fn(),
      analyzeCombinedPullRequests: vi.fn()
    })).rejects.toThrow("Group code-lifecycle runs are not supported yet")
  })

  test("continues group PR collection after failures and combines successful repositories", async () => {
    const dataset = Object.assign(new MemoryDataset(), { close: vi.fn() })
    const fetchPullRequests = vi.fn(async (repository: string) => {
      if (repository === "owner/two") throw new Error("API unavailable")
      return []
    })
    const config: RepoCrumbsConfig = {
      configPath: "/tmp/.repocrumbs.jsonc",
      repositories: ["owner/one", "owner/two"],
      dataset: "/tmp/dataset.sqlite",
      insights: [{ type: "pr-activity", start: "2026-01-01", end: "2026-01-31", combine: true }]
    }
    const result = await runPlan(config, {}, {
      openDataset: vi.fn(async () => dataset as Dataset & { close(): void }),
      collectGit: vi.fn(),
      fetchPullRequests,
      analyzeCode: vi.fn(),
      analyzePullRequests: vi.fn(async (_dataset, repository) => ({ repository })),
      analyzeCombinedPullRequests: vi.fn(async (_dataset, repositories) => ({ repositories }))
    })

    expect(fetchPullRequests).toHaveBeenCalledTimes(2)
    expect(result.failed).toBe(true)
    expect(result.insights["pr-activity"].repositories).toEqual([
      { repository: "github.com/owner/one", result: { repository: "owner/one" } },
      { repository: "github.com/owner/two", error: "API unavailable" }
    ])
    expect(result.insights["pr-activity"].combined).toEqual({
      repositories: ["github.com/owner/one"],
      excluded: ["github.com/owner/two"],
      result: { repositories: ["owner/one"] }
    })
  })
})
