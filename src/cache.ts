import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

import type { PullRequest, TelemetryCache } from "./model.js"

export function defaultCachePath(repository: string): string {
  return path.join(process.cwd(), ".github-telemetry", "cache", `github-telemetry_${repository.replaceAll("/", "_")}.json`)
}

export async function readCache(cachePath: string, repository: string, includeIncomplete = false): Promise<TelemetryCache | null> {
  try {
    const cache = JSON.parse(await readFile(cachePath, "utf8")) as TelemetryCache
    if (cache.schemaVersion !== 1 || cache.repository !== repository || (!cache.complete && !includeIncomplete)) return null
    return cache
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null
    throw error
  }
}

export async function writeCache(cachePath: string, repository: string, pullRequests: PullRequest[], complete: boolean): Promise<void> {
  const cache: TelemetryCache = {
    schemaVersion: 1,
    repository,
    fetchedAt: new Date().toISOString(),
    complete,
    pullRequests
  }
  const temporaryPath = `${cachePath}.tmp`
  await mkdir(path.dirname(cachePath), { recursive: true })
  await writeFile(temporaryPath, `${JSON.stringify(cache, null, 2)}\n`, "utf8")
  await rename(temporaryPath, cachePath)
}
