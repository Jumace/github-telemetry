import type { Dataset, FunctionLifetime } from "../domain/history.js"
import { parseTypeScriptFunctions, type TypeScriptFunction } from "../languages/typescript.js"

type ActiveFunction = TypeScriptFunction & {
  path: string
  introducedIn: string
  introducedAt: string
  firstChangedIn: string | null
  firstChangedAt: string | null
  changeCount: number
}

function key(path: string, fn: TypeScriptFunction): string {
  return `${path}:${fn.kind}:${fn.name}`
}

export async function trackFunctionLifetimes(dataset: Dataset): Promise<FunctionLifetime[]> {
  const commits = new Map((await dataset.commits()).map((commit) => [commit.sha, commit]))
  const active = new Map<string, ActiveFunction>()
  const completed: FunctionLifetime[] = []

  for (const change of await dataset.changes()) {
    const commit = commits.get(change.commitSha)
    if (!commit) throw new Error(`Missing commit ${change.commitSha} for file change.`)
    if (change.newContent === undefined) {
      throw new Error("Function analysis requires file snapshots. Re-collect the dataset with the current collector.")
    }
    const parsed = change.newContent === null ? [] : parseTypeScriptFunctions(change.newContent, change.path)
    const current = new Map(parsed.map((fn) => [key(change.path, fn), fn]))
    const affected = [...active.entries()].filter(([, fn]) => fn.path === change.path || fn.path === change.previousPath)

    for (const [entryKey, fn] of affected) {
      const next = current.get(entryKey.replace(`${fn.path}:`, `${change.path}:`))
      if (!next) {
        if (!fn.firstChangedIn) {
          fn.firstChangedIn = commit.sha
          fn.firstChangedAt = commit.committedAt
        }
        completed.push({
          path: fn.path,
          name: fn.name,
          kind: fn.kind,
          introducedIn: fn.introducedIn,
          introducedAt: fn.introducedAt,
          firstChangedIn: fn.firstChangedIn,
          firstChangedAt: fn.firstChangedAt,
          changeCount: fn.changeCount + 1,
          deletedIn: commit.sha,
          deletedAt: commit.committedAt
        })
        active.delete(entryKey)
      } else {
        if (next.bodyHash !== fn.bodyHash) {
          fn.changeCount += 1
          fn.bodyHash = next.bodyHash
          if (!fn.firstChangedIn) {
            fn.firstChangedIn = commit.sha
            fn.firstChangedAt = commit.committedAt
          }
        }
        const nextKey = key(change.path, next)
        if (nextKey !== entryKey) active.delete(entryKey)
        fn.path = change.path
        active.set(nextKey, fn)
        current.delete(nextKey)
      }
    }

    for (const fn of current.values()) {
      active.set(key(change.path, fn), {
        ...fn,
        path: change.path,
        introducedIn: commit.sha,
        introducedAt: commit.committedAt,
        firstChangedIn: null,
        firstChangedAt: null,
        changeCount: 0
      })
    }
  }

  completed.push(...[...active.values()].map((fn) => ({
    path: fn.path,
    name: fn.name,
    kind: fn.kind,
    introducedIn: fn.introducedIn,
    introducedAt: fn.introducedAt,
    firstChangedIn: fn.firstChangedIn,
    firstChangedAt: fn.firstChangedAt,
    changeCount: fn.changeCount,
    deletedIn: null,
    deletedAt: null
  })))
  return completed
}
