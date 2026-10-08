import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { describe, expect, test } from "vitest"

import { readCache, writeCache } from "../src/cache.js"

describe("cache", () => {
  test("distinguishes complete and incomplete raw data", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "github-telemetry-cache-"))
    const cachePath = path.join(directory, "cache.json")
    await writeCache(cachePath, "owner/repo", [], false)
    expect(await readCache(cachePath, "owner/repo")).toBeNull()
    expect((await readCache(cachePath, "owner/repo", true))?.complete).toBe(false)
    await writeCache(cachePath, "owner/repo", [], true)
    expect((await readCache(cachePath, "owner/repo"))?.complete).toBe(true)
    await rm(directory, { recursive: true })
  })
})
