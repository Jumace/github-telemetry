import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

import type { PullRequest, PullRequestMetadata, TelemetryCheckpoint } from "./model.js"

export class GitHubRateLimitError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "GitHubRateLimitError"
  }
}

export function defaultCheckpointPath(repository: string, start: string, end: string): string {
  const name = `github-telemetry_${repository.replaceAll("/", "_")}_${start}_${end}.checkpoint.json`
  return path.join(process.cwd(), ".github-telemetry", name)
}

export async function readCheckpoint(
  checkpointPath: string,
  repository: string,
  start: string,
  end: string
): Promise<TelemetryCheckpoint | null> {
  try {
    const checkpoint = JSON.parse(await readFile(checkpointPath, "utf8")) as TelemetryCheckpoint
    if (checkpoint.repository !== repository || checkpoint.start !== start || checkpoint.end !== end) return null
    return checkpoint
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null
    throw error
  }
}

export async function writeCheckpoint(
  checkpointPath: string,
  repository: string,
  start: string,
  end: string,
  relevant: PullRequestMetadata[],
  completed: PullRequest[]
): Promise<void> {
  const checkpoint: TelemetryCheckpoint = {
    repository,
    start,
    end,
    relevant,
    completed,
    updatedAt: new Date().toISOString()
  }
  const temporaryPath = `${checkpointPath}.tmp`
  await mkdir(path.dirname(checkpointPath), { recursive: true })
  await writeFile(temporaryPath, `${JSON.stringify(checkpoint, null, 2)}\n`, "utf8")
  await rename(temporaryPath, checkpointPath)
}
