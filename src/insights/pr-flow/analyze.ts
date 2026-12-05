import type { Dataset, PullRequestRecord } from "../../domain/history.js"

const DAY_MS = 86_400_000

export type DurationDistribution = {
  count: number
  median: number | null
  p75: number | null
  p90: number | null
}

export type PullRequestFlowReport = {
  repository: string
  start: string
  end: string
  asOf: string
  cohortCount: number
  completed: DurationDistribution
  openAtEnd: {
    count: number
    ageDays: DurationDistribution
  }
  excluded: {
    missingCreatedAt: number
    invalidClosureTimestamp: number
    invalidDuration: number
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

function distribution(values: number[]): DurationDistribution {
  const sorted = [...values].sort((a, b) => a - b)
  return {
    count: sorted.length,
    median: quantile(sorted, 0.5),
    p75: quantile(sorted, 0.75),
    p90: quantile(sorted, 0.9)
  }
}

function closureTimestamp(pr: PullRequestRecord): number | null {
  const value = pr.closedAt ?? pr.mergedAt
  if (value === null) return null
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? timestamp : Number.NaN
}

function summarizePullRequests(
  pullRequests: PullRequestRecord[],
  repository: string,
  start: string,
  end: string,
  now: Date
): PullRequestFlowReport {
  const endOfRange = Date.parse(`${end}T23:59:59.999Z`)
  const cutoff = Math.min(endOfRange, now.getTime())
  const startTime = Date.parse(`${start}T00:00:00.000Z`)
  const cohort: Array<{ pr: PullRequestRecord; createdAt: number }> = []
  let missingCreatedAt = 0

  for (const pr of pullRequests) {
    const createdAt = Date.parse(pr.createdAt)
    if (!Number.isFinite(createdAt)) {
      missingCreatedAt += 1
      continue
    }
    if (createdAt >= startTime && createdAt <= endOfRange) cohort.push({ pr, createdAt })
  }

  const completedDurations: number[] = []
  const openAges: number[] = []
  let invalidClosureTimestamp = 0
  let invalidDuration = 0

  for (const { pr, createdAt } of cohort) {
    const closedAt = closureTimestamp(pr)
    if (Number.isNaN(closedAt)) {
      invalidClosureTimestamp += 1
      continue
    }
    if (closedAt !== null && closedAt <= cutoff) {
      const duration = (closedAt - createdAt) / DAY_MS
      if (duration < 0 || !Number.isFinite(duration)) {
        invalidDuration += 1
        continue
      }
      completedDurations.push(duration)
    } else if (createdAt <= cutoff) {
      openAges.push((cutoff - createdAt) / DAY_MS)
    }
  }

  return {
    repository,
    start,
    end,
    asOf: new Date(cutoff).toISOString(),
    cohortCount: cohort.length,
    completed: distribution(completedDurations),
    openAtEnd: { count: openAges.length, ageDays: distribution(openAges) },
    excluded: { missingCreatedAt, invalidClosureTimestamp, invalidDuration }
  }
}

async function completePullRequests(dataset: Dataset, repository: string): Promise<PullRequestRecord[]> {
  const complete = await dataset.pullRequestsComplete?.(repository)
  if (complete === false) {
    throw new Error(`GitHub collection for ${repository} is incomplete. Re-run collection to resume it.`)
  }
  const pullRequests = await dataset.pullRequests(repository)
  if (pullRequests.length === 0 && complete !== true) {
    throw new Error(`No GitHub data collected for ${repository}. Run "collect github" first.`)
  }
  return pullRequests
}

export async function analyzePullRequestFlow(
  dataset: Dataset,
  repository: string,
  start: string,
  end: string,
  now = new Date()
): Promise<PullRequestFlowReport> {
  return summarizePullRequests(await completePullRequests(dataset, repository), repository, start, end, now)
}

export async function analyzeCombinedPullRequestFlow(
  dataset: Dataset,
  repositories: string[],
  start: string,
  end: string,
  now = new Date()
): Promise<PullRequestFlowReport> {
  const records = await Promise.all(repositories.map((repository) => completePullRequests(dataset, repository)))
  return summarizePullRequests(records.flat(), "combined", start, end, now)
}
