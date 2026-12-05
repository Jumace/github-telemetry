import type { Dataset, FileChange } from "../../domain/history.js"

const TOP_COUNT = 20

export type Hotspot = {
  path: string
  changes: number
  additions: number
  deletions: number
  churn: number
  firstChangedAt: string
  lastChangedAt: string
}

export type CodeHotspotsReport = {
  repository: string
  asOf: string | null
  commitCount: number
  fileChangeCount: number
  fileCount: number
  totalAdditions: number
  totalDeletions: number
  totalChurn: number
  topFiles: Hotspot[]
  topDirectories: Hotspot[]
}

type MutableHotspot = Omit<Hotspot, "firstChangedAt" | "lastChangedAt"> & {
  firstChangedAt: string | null
  lastChangedAt: string | null
}

function normalizedPath(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\/+/, "").replace(/\/+$/, "")
}

function ancestorDirectories(filePath: string): string[] {
  const parts = normalizedPath(filePath).split("/").filter(Boolean)
  if (parts.length < 2) return ["(root)"]
  const directories: string[] = []
  for (let index = 1; index < parts.length; index += 1) {
    directories.push(parts.slice(0, index).join("/"))
  }
  return directories
}

function addChange(target: Map<string, MutableHotspot>, key: string, change: FileChange, date: string): void {
  let item = target.get(key)
  if (!item) {
    item = {
      path: key,
      changes: 0,
      additions: 0,
      deletions: 0,
      churn: 0,
      firstChangedAt: null,
      lastChangedAt: null
    }
    target.set(key, item)
  }
  item.changes += 1
  item.additions += change.additions
  item.deletions += change.deletions
  item.churn += change.additions + change.deletions
  if (item.firstChangedAt === null || date < item.firstChangedAt) item.firstChangedAt = date
  if (item.lastChangedAt === null || date > item.lastChangedAt) item.lastChangedAt = date
}

function rankHotspots(items: Map<string, MutableHotspot>): Hotspot[] {
  return [...items.values()]
    .sort((a, b) => b.changes - a.changes || b.churn - a.churn || a.path.localeCompare(b.path))
    .slice(0, TOP_COUNT)
    .map((item) => ({
      ...item,
      firstChangedAt: item.firstChangedAt ?? "",
      lastChangedAt: item.lastChangedAt ?? ""
    }))
}

export async function analyzeCodeHotspots(dataset: Dataset, repository = "repository"): Promise<CodeHotspotsReport> {
  const [commits, changes] = await Promise.all([dataset.commits(), dataset.changes()])
  const commitDates = new Map(commits.map((commit) => [commit.sha, commit.committedAt]))
  const validDates = commits.map((commit) => commit.committedAt).filter((date) => Number.isFinite(Date.parse(date)))
  const asOf = validDates.sort().at(-1) ?? null
  const files = new Map<string, MutableHotspot>()
  const directories = new Map<string, MutableHotspot>()
  const includedCommits = new Set<string>()
  let totalAdditions = 0
  let totalDeletions = 0
  let fileChangeCount = 0

  for (const change of changes) {
    const date = commitDates.get(change.commitSha)
    if (!date || !Number.isFinite(Date.parse(date))) continue
    const filePath = normalizedPath(change.path)
    if (!filePath) continue
    includedCommits.add(change.commitSha)
    fileChangeCount += 1
    totalAdditions += change.additions
    totalDeletions += change.deletions
    addChange(files, filePath, change, date)
    for (const directory of ancestorDirectories(filePath)) addChange(directories, directory, change, date)
  }

  return {
    repository,
    asOf,
    commitCount: includedCommits.size,
    fileChangeCount,
    fileCount: files.size,
    totalAdditions,
    totalDeletions,
    totalChurn: totalAdditions + totalDeletions,
    topFiles: rankHotspots(files),
    topDirectories: rankHotspots(directories)
  }
}
