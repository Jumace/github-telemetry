import { mkdtemp, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { describe, expect, test } from "vitest"

import { loadConfig } from "../src/config.js"

describe("loadConfig", () => {
  test("discovers JSONC and resolves configured paths from the config directory", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-config-"))
    try {
      await writeFile(path.join(directory, ".repocrumbs.jsonc"), `{
        // One-repository plan
        "repositories": ["owner/repo"],
        "dataset": "data/group.sqlite",
        "report": {
          "insights": [
            { "type": "code-lifecycle", "branches": ["main"], "limit": 4, },
            { "type": "pr-activity", "start": "2026-01-01", "end": "2026-01-31" },
            { "type": "pr-flow", "start": "2026-01-01", "end": "2026-01-31", "combine": true },
            { "type": "review-feedback", "start": "2026-01-01", "end": "2026-01-31", "combine": true },
            { "type": "code-hotspots", "branches": "default", "limit": 20 },
          ],
          "outputs": { "json": "out/report.json", "html": "out/report.html" },
        },
      }`)

      await expect(loadConfig(undefined, directory)).resolves.toMatchObject({
        repositories: ["owner/repo"],
        dataset: path.join(directory, "data/group.sqlite"),
        insights: [
          { type: "code-lifecycle", branches: ["main"], limit: 4 },
          { type: "pr-activity", start: "2026-01-01", end: "2026-01-31" },
          { type: "pr-flow", start: "2026-01-01", end: "2026-01-31", combine: true },
          { type: "review-feedback", start: "2026-01-01", end: "2026-01-31", combine: true },
          { type: "code-hotspots", branches: "default", limit: 20 }
        ],
        jsonOutput: path.join(directory, "out/report.json"),
        htmlOutput: path.join(directory, "out/report.html")
      })
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  test("rejects unknown keys and invalid dates", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "repocrumbs-config-"))
    try {
      const configPath = path.join(directory, ".repocrumbs.jsonc")
      await writeFile(configPath, JSON.stringify({
        repositories: ["owner/repo"],
        report: { insights: [{ type: "pr-activity", start: "2026-02-30", end: "2026-03-01" }] },
        typo: true
      }))
      await expect(loadConfig(undefined, directory)).rejects.toThrow("Unknown config key: typo")
      await writeFile(configPath, JSON.stringify({
        repositories: ["owner/repo"],
        report: { insights: [{ type: "pr-activity", start: "2026-02-30", end: "2026-03-01" }] }
      }))
      await expect(loadConfig(undefined, directory)).rejects.toThrow()
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})
