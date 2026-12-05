import type { Dataset, PullRequestRecord, PullRequestReview } from "../../domain/history.js"

const DAY_MS = 86_400_000

export type ReviewLatency = {
  count: number
  median: number | null
  p75: number | null
  p90: number | null
}

export type FirstHumanReviewLatency = ReviewLatency & { noReviewCount: number }
export type FirstHumanApprovalLatency = ReviewLatency & { noApprovalCount: number }

export type ReviewFeedbackReport = {
  repository: string
  start: string
  end: string
  asOf: string
  cohortCount: number
  firstHumanReview: FirstHumanReviewLatency
  firstHumanApproval: FirstHumanApprovalLatency
  excluded: {
    missingCreatedAt: number
    missingReviewData: number
  }
}

function quantile(sorted: number[], percentile: number): number | null {
  if (!sorted.length) return null
  const position = (sorted.length - 1) * percentile
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  return Math.round((sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)) * 100) / 100
}

function latency(values: number[]): ReviewLatency {
  const sorted = [...values].sort((a, b) => a - b)
  return {
    count: sorted.length,
    median: quantile(sorted, 0.5),
    p75: quantile(sorted, 0.75),
    p90: quantile(sorted, 0.9)
  }
}

function firstReviewAt(
  reviews: PullRequestReview[],
  authorLogin: string | null | undefined,
  cutoff: number,
  approvedOnly: boolean
): number | null {
  const eligible = reviews.flatMap((review) => {
    const timestamp = Date.parse(review.submittedAt)
    if (!Number.isFinite(timestamp) || timestamp > cutoff || review.authorIsBot) return []
    if (
      !review.authorLogin ||
      (authorLogin && review.authorLogin.toLowerCase() === authorLogin.toLowerCase())
    ) return []
    if (review.state === "PENDING" || review.state === "DISMISSED") return []
    if (approvedOnly && review.state !== "APPROVED") return []
    return [timestamp]
  })
  return eligible.length ? Math.min(...eligible) : null
}

function summarize(
  pullRequests: PullRequestRecord[],
  repository: string,
  start: string,
  end: string,
  now: Date
): ReviewFeedbackReport {
  const endOfRange = Date.parse(`${end}T23:59:59.999Z`)
  const cutoff = Math.min(endOfRange, now.getTime())
  const startTime = Date.parse(`${start}T00:00:00.000Z`)
  const cohort: Array<{ pr: PullRequestRecord; createdAt: number }> = []
  let missingCreatedAt = 0
  for (const pr of pullRequests) {
    const createdAt = Date.parse(pr.createdAt)
    if (!Number.isFinite(createdAt)) {
      missingCreatedAt += 1
    } else if (createdAt >= startTime && createdAt <= endOfRange) {
      cohort.push({ pr, createdAt })
    }
  }

  const reviewLatencyDays: number[] = []
  const approvalLatencyDays: number[] = []
  let noReviewCount = 0
  let noApprovalCount = 0
  let missingReviewData = 0
  for (const { pr, createdAt } of cohort) {
    if (!pr.reviews) {
      missingReviewData += 1
      continue
    }
    const firstReview = firstReviewAt(pr.reviews, pr.authorLogin, cutoff, false)
    const firstApproval = firstReviewAt(pr.reviews, pr.authorLogin, cutoff, true)
    if (firstReview === null) noReviewCount += 1
    else reviewLatencyDays.push((firstReview - createdAt) / DAY_MS)
    if (firstApproval === null) noApprovalCount += 1
    else approvalLatencyDays.push((firstApproval - createdAt) / DAY_MS)
  }

  return {
    repository,
    start,
    end,
    asOf: new Date(cutoff).toISOString(),
    cohortCount: cohort.length,
    firstHumanReview: { ...latency(reviewLatencyDays), noReviewCount },
    firstHumanApproval: {
      ...latency(approvalLatencyDays),
      noApprovalCount
    },
    excluded: { missingCreatedAt, missingReviewData }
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

export async function analyzeReviewFeedback(
  dataset: Dataset,
  repository: string,
  start: string,
  end: string,
  now = new Date()
): Promise<ReviewFeedbackReport> {
  return summarize(await completePullRequests(dataset, repository), repository, start, end, now)
}

export async function analyzeCombinedReviewFeedback(
  dataset: Dataset,
  repositories: string[],
  start: string,
  end: string,
  now = new Date()
): Promise<ReviewFeedbackReport> {
  const records = await Promise.all(repositories.map((repository) => completePullRequests(dataset, repository)))
  return summarize(records.flat(), "combined", start, end, now)
}
