import { aggregate } from "../aggregate.js"
import type { ReportData } from "../model.js"
import type { Dataset } from "../domain/history.js"

export async function analyzePullRequestActivity(
  dataset: Dataset,
  repository: string,
  start: string,
  end: string,
  now = new Date()
): Promise<ReportData> {
  const pullRequests = await dataset.pullRequests(repository)
  if (pullRequests.length === 0) {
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
