import { execFile } from "node:child_process"
import { promisify } from "node:util"

import type { CommitRecord, DiffHunk, FileChange, Dataset } from "../domain/history.js"

const execFileAsync = promisify(execFile)

async function git(repositoryPath: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", ["-C", repositoryPath, ...args], { maxBuffer: 100 * 1024 * 1024 })
  return stdout
}

async function fileContent(repositoryPath: string, revision: string, filePath: string): Promise<string | null> {
  try {
    return await git(repositoryPath, ["show", `${revision}:${filePath}`])
  } catch {
    return null
  }
}

function parseCommitLog(output: string): CommitRecord[] {
  return output.split("\x1e").filter((record) => record.includes("\x00")).map((rawRecord) => {
    const record = rawRecord.replace(/^\s+/, "")
    const [sha, parentText, authorName, authorEmail, authoredAt, committedAt, subject, ...bodyParts] = record.split("\x00")
    return {
      sha,
      parents: parentText ? parentText.split(" ") : [],
      authorName,
      authorEmail,
      authoredAt,
      committedAt,
      subject,
      body: bodyParts.join("\x00").replace(/\n$/, "")
    }
  })
}

function parseHunkHeader(line: string): DiffHunk {
  const match = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/)
  if (!match) throw new Error(`Invalid Git hunk header: ${line}`)
  return {
    oldStart: Number(match[1]),
    oldCount: Number(match[2] ?? 1),
    newStart: Number(match[3]),
    newCount: Number(match[4] ?? 1),
    addedLines: []
  }
}

function unquotePath(value: string): string {
  return value.startsWith('"') && value.endsWith('"') ? JSON.parse(value) as string : value
}

function parseChanges(commitSha: string, output: string): FileChange[] {
  const changes: FileChange[] = []
  let current: FileChange | null = null
  let hunk: DiffHunk | null = null

  for (const line of output.split("\n")) {
    if (line.startsWith("diff --git ")) {
      if (current) changes.push(current)
      const match = line.match(/^diff --git a\/(.+) b\/(.+)$/)
      if (!match) throw new Error(`Unable to parse Git file header: ${line}`)
      current = {
        commitSha,
        path: unquotePath(match[2]),
        previousPath: unquotePath(match[1]),
        status: "modified",
        additions: 0,
        deletions: 0,
        hunks: []
      }
      hunk = null
      continue
    }
    if (!current) continue
    if (line.startsWith("new file mode")) current.status = "added"
    else if (line.startsWith("deleted file mode")) current.status = "deleted"
    else if (line.startsWith("rename from ")) {
      current.status = "renamed"
      current.previousPath = unquotePath(line.slice("rename from ".length))
    } else if (line.startsWith("rename to ")) current.path = unquotePath(line.slice("rename to ".length))
    else if (line.startsWith("copy from ")) {
      current.status = "copied"
      current.previousPath = unquotePath(line.slice("copy from ".length))
    } else if (line.startsWith("copy to ")) current.path = unquotePath(line.slice("copy to ".length))
    else if (line.startsWith("@@ ")) {
      hunk = parseHunkHeader(line)
      current.hunks.push(hunk)
    } else if (hunk && line.startsWith("+") && !line.startsWith("+++")) {
      hunk.addedLines.push(line.slice(1))
      current.additions += 1
    } else if (hunk && line.startsWith("-") && !line.startsWith("---")) {
      current.deletions += 1
    }
  }
  if (current) changes.push(current)
  return changes
}

export type GitCollectionResult = {
  commits: number
  changes: number
}

export async function collectGitRepository(
  repositoryPath: string,
  dataset: Dataset,
  options: { refs?: string[]; limit?: number } = {}
): Promise<GitCollectionResult> {
  const format = "%H%x00%P%x00%an%x00%ae%x00%aI%x00%cI%x00%s%x00%b%x1e"
  const refs = options.refs
  const commitOutputs = refs
    ? await Promise.all(refs.map(async (ref) => git(repositoryPath, [
        "log", "--reverse", ...(options.limit ? [`--max-count=${options.limit}`] : []), `--format=${format}`, ref
      ])))
    : [await git(repositoryPath, [
        "log", "--reverse", ...(options.limit ? [`--max-count=${options.limit}`] : []), `--format=${format}`, "--all"
      ])]
  const commits = [...new Map(commitOutputs.flatMap(parseCommitLog).map((commit) => [commit.sha, commit])).values()]
  if (refs) commits.sort((a, b) => a.committedAt.localeCompare(b.committedAt))
  const existing = new Set((await dataset.commits()).map((commit) => commit.sha))
  let commitCount = 0
  let changeCount = 0
  for (const commit of commits) {
    if (existing.has(commit.sha)) continue
    const diff = await git(repositoryPath, ["diff-tree", "--root", "--no-commit-id", "--unified=0", "--find-renames", "--find-copies", "--format=", commit.sha])
    const changes = parseChanges(commit.sha, diff)
    const parent = commit.parents[0] ?? null
    for (const change of changes) {
      change.oldContent = parent && change.previousPath ? await fileContent(repositoryPath, parent, change.previousPath) : null
      change.newContent = await fileContent(repositoryPath, commit.sha, change.path)
    }
    if (dataset.addCommitAndChanges) await dataset.addCommitAndChanges(commit, changes)
    else {
      await dataset.addCommit(commit)
      await dataset.addChanges(changes)
    }
    commitCount += 1
    changeCount += changes.length
  }
  return { commits: commitCount, changes: changeCount }
}
