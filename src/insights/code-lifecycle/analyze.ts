import path from "node:path"

import type { Dataset, FunctionLifetime, LineLifetime } from "../../domain/history.js"
import { trackFunctionLifetimes } from "../../history/function-tracker.js"
import { trackLineLifetimes } from "../../history/line-tracker.js"

const WINDOWS_DAYS = [1, 7, 30, 90] as const
const DAY_MS = 86_400_000

type LifecycleEntity = {
  path: string
  introducedAt: string
  firstChangedAt: string | null
  deletedAt: string | null
  changeCount: number
}

export type LifecycleMetrics = {
  population: number
  timeToFirstChangeDays: { count: number; median: number | null; p75: number | null; p90: number | null }
  changedWithinDays: Record<string, { eligible: number; changed: number; rate: number | null }>
  survivalDays: Record<string, { eligible: number; surviving: number; rate: number | null }>
  revisionCounts: Record<"0" | "1" | "2" | "3+", number>
  averageRevisions: number
}

export type LifecycleGroup = { group: string; metrics: LifecycleMetrics }

export type CodeLifecycleReport = {
  asOf: string | null
  windowsDays: readonly number[]
  lines: {
    overall: LifecycleMetrics
    byIntroductionMonth: LifecycleGroup[]
    byDirectory: LifecycleGroup[]
  }
  functions: {
    overall: LifecycleMetrics
    byIntroductionMonth: LifecycleGroup[]
    byDirectory: LifecycleGroup[]
  }
}

function quantile(sorted: number[], percentile: number): number | null {
  if (!sorted.length) return null
  const position = (sorted.length - 1) * percentile
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  const value = sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
  return Math.round(value * 100) / 100
}

function rate(count: number, eligible: number): number | null {
  return eligible ? Math.round(count / eligible * 10_000) / 10_000 : null
}

function summarize(entities: LifecycleEntity[], asOf: number): LifecycleMetrics {
  const changedDurations = entities.flatMap((entity) => {
    if (!entity.firstChangedAt) return []
    const duration = (Date.parse(entity.firstChangedAt) - Date.parse(entity.introducedAt)) / DAY_MS
    return Number.isFinite(duration) && duration >= 0 ? [duration] : []
  }).sort((a, b) => a - b)
  const changedWithinDays: LifecycleMetrics["changedWithinDays"] = {}
  const survivalDays: LifecycleMetrics["survivalDays"] = {}

  for (const days of WINDOWS_DAYS) {
    const durationMs = days * DAY_MS
    const eligible = entities.filter((entity) => asOf - Date.parse(entity.introducedAt) >= durationMs)
    const changed = eligible.filter((entity) => {
      if (!entity.firstChangedAt) return false
      const duration = Date.parse(entity.firstChangedAt) - Date.parse(entity.introducedAt)
      return duration >= 0 && duration <= durationMs
    }).length
    const surviving = eligible.filter((entity) => {
      if (!entity.deletedAt) return true
      return Date.parse(entity.deletedAt) - Date.parse(entity.introducedAt) > durationMs
    }).length
    changedWithinDays[String(days)] = { eligible: eligible.length, changed, rate: rate(changed, eligible.length) }
    survivalDays[String(days)] = { eligible: eligible.length, surviving, rate: rate(surviving, eligible.length) }
  }

  const revisionCounts: LifecycleMetrics["revisionCounts"] = { "0": 0, "1": 0, "2": 0, "3+": 0 }
  for (const entity of entities) {
    const bucket = entity.changeCount >= 3 ? "3+" : String(entity.changeCount) as "0" | "1" | "2"
    revisionCounts[bucket] += 1
  }

  return {
    population: entities.length,
    timeToFirstChangeDays: {
      count: changedDurations.length,
      median: quantile(changedDurations, 0.5),
      p75: quantile(changedDurations, 0.75),
      p90: quantile(changedDurations, 0.9)
    },
    changedWithinDays,
    survivalDays,
    revisionCounts,
    averageRevisions: entities.length
      ? Math.round(entities.reduce((total, entity) => total + entity.changeCount, 0) / entities.length * 100) / 100
      : 0
  }
}

function grouped(
  entities: LifecycleEntity[],
  keyFor: (entity: LifecycleEntity) => string,
  asOf: number
): LifecycleGroup[] {
  const groups = new Map<string, LifecycleEntity[]>()
  for (const entity of entities) {
    const key = keyFor(entity)
    const group = groups.get(key) ?? []
    group.push(entity)
    groups.set(key, group)
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([group, members]) => ({ group, metrics: summarize(members, asOf) }))
}

function directoryOf(filePath: string): string {
  const directory = path.posix.dirname(filePath.replaceAll("\\", "/"))
  return directory === "." ? "(root)" : directory
}

function section<T extends LifecycleEntity>(entities: T[], asOf: number): {
  overall: LifecycleMetrics
  byIntroductionMonth: LifecycleGroup[]
  byDirectory: LifecycleGroup[]
} {
  return {
    overall: summarize(entities, asOf),
    byIntroductionMonth: grouped(entities, (entity) => entity.introducedAt.slice(0, 7), asOf),
    byDirectory: grouped(entities, (entity) => directoryOf(entity.path), asOf)
  }
}

export async function analyzeCodeLifecycle(dataset: Dataset): Promise<CodeLifecycleReport> {
  const commits = await dataset.commits()
  const asOf = commits.reduce<number | null>((latest, commit) => {
    const timestamp = Date.parse(commit.committedAt)
    return Number.isFinite(timestamp) && (latest === null || timestamp > latest) ? timestamp : latest
  }, null)
  if (asOf === null) {
    return {
      asOf: null,
      windowsDays: WINDOWS_DAYS,
      lines: section<LineLifetime>([], 0),
      functions: section<FunctionLifetime>([], 0)
    }
  }

  const [lines, functions] = await Promise.all([
    trackLineLifetimes(dataset),
    trackFunctionLifetimes(dataset)
  ])
  return {
    asOf: new Date(asOf).toISOString(),
    windowsDays: WINDOWS_DAYS,
    lines: section(lines, asOf),
    functions: section(functions, asOf)
  }
}
