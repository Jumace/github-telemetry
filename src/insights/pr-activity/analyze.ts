import { aggregate } from "../../aggregate.js"
import type { ReportData } from "../../model.js"
import type { Dataset } from "../../domain/history.js"

export async function analyzePullRequestActivity(
  dataset: Dataset,
  repository: string,
  start: string,
  end: string,
  now = new Date()
): Promise<ReportData> {
  const complete = await dataset.pullRequestsComplete?.(repository)
  if (complete === false) {
    throw new Error(`GitHub collection for ${repository} is incomplete. Re-run collection to resume it.`)
  }
  const pullRequests = await dataset.pullRequests(repository)
  if (pullRequests.length === 0 && complete !== true) {
    throw new Error(`No GitHub data collected for ${repository}. Run "collect github" first.`)
  }
  return {
    repository,
    start,
    end,
    generatedAt: now.toISOString(),
    points: aggregate(pullRequests, start, end, now)
  }
}

export async function analyzeCombinedPullRequestActivity(
  dataset: Dataset,
  repositories: string[],
  start: string,
  end: string,
  now = new Date()
): Promise<ReportData> {
  const pullRequests = (await Promise.all(repositories.map((repository) => dataset.pullRequests(repository)))).flat()
  return {
    repository: "combined",
    start,
    end,
    generatedAt: now.toISOString(),
    points: aggregate(pullRequests, start, end, now)
  }
}
