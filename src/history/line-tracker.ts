import type { CommitRecord, Dataset, DiffHunk, FileChange, LineLifetime } from "../domain/history.js"

type ActiveLine = {
  path: string
  line: number
  content: string
  introducedIn: string
  introducedAt: string
  firstChangedIn: string | null
  firstChangedAt: string | null
}

function lineRange(start: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) => start + index)
}

function updateHunk(
  active: Map<string, ActiveLine>,
  completed: LineLifetime[],
  change: FileChange,
  commit: CommitRecord,
  hunk: DiffHunk
): void {
  const oldLines = lineRange(hunk.oldStart, hunk.oldCount)
  const oldEnd = hunk.oldStart + hunk.oldCount
  const delta = hunk.newCount - hunk.oldCount
  const affected = [...active.values()].filter((line) => line.path === change.path || line.path === change.previousPath)

  for (const line of affected) {
    if (oldLines.includes(line.line)) {
      if (!line.firstChangedIn) {
        line.firstChangedIn = commit.sha
        line.firstChangedAt = commit.committedAt
      }
      if (line.line >= oldEnd || hunk.oldCount === 0) line.line += delta
      else {
        active.delete(`${line.path}:${line.line}`)
        completed.push({
          path: line.path,
          content: line.content,
          introducedIn: line.introducedIn,
          introducedAt: line.introducedAt,
          firstChangedIn: line.firstChangedIn,
          firstChangedAt: line.firstChangedAt,
          changeCount: line.firstChangedIn ? 1 : 0,
          deletedIn: commit.sha,
          deletedAt: commit.committedAt
        })
      }
    } else if (line.line >= oldEnd || hunk.oldCount === 0 && line.line >= hunk.oldStart) {
      active.delete(`${line.path}:${line.line}`)
      line.line += delta
      active.set(`${line.path}:${line.line}`, line)
    }
  }

  hunk.addedLines.forEach((content, index) => {
    const line = hunk.newStart + index
    active.set(`${change.path}:${line}`, {
      path: change.path,
      line,
      content,
      introducedIn: commit.sha,
      introducedAt: commit.committedAt,
      firstChangedIn: null,
      firstChangedAt: null
    })
  })
}

export async function trackLineLifetimes(dataset: Dataset): Promise<LineLifetime[]> {
  const commits = new Map((await dataset.commits()).map((commit) => [commit.sha, commit]))
  const changes = await dataset.changes()
  const active = new Map<string, ActiveLine>()
  const completed: LineLifetime[] = []

  for (const change of changes) {
    const commit = commits.get(change.commitSha)
    if (!commit) throw new Error(`Missing commit ${change.commitSha} for file change.`)
    for (const hunk of change.hunks) updateHunk(active, completed, change, commit, hunk)
  }

  completed.push(...[...active.values()].map((line) => ({
    path: line.path,
    content: line.content,
    introducedIn: line.introducedIn,
    introducedAt: line.introducedAt,
    firstChangedIn: line.firstChangedIn,
    firstChangedAt: line.firstChangedAt,
    changeCount: line.firstChangedIn ? 1 : 0,
    deletedIn: null,
    deletedAt: null
  })))
  return completed
}
