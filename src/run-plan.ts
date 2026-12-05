import { analyzeCodeLifecycle } from "./analysis/code-lifecycle.js"
import { analyzeCombinedPullRequestActivity, analyzePullRequestActivity } from "./analysis/pr-activity.js"
import { collectGitRepository } from "./collection/git.js"
import type { RepoCrumbsConfig, ReportInsight } from "./config.js"
import { SqliteDataset } from "./dataset/sqlite.js"
import type { Dataset } from "./domain/history.js"
import { fetchPullRequestsGraphql, validateRepository } from "./github.js"
import { validateDate } from "./aggregate.js"
import { repositoryIdentity } from "./domain/repository.js"
import type { PullRequestRecord } from "./domain/history.js"

export type InsightResult = {
  repositories: Array<{ repository: string; result?: unknown; error?: string }>
  combined?: { repositories: string[]; excluded: string[]; result?: unknown }
}

export type ReportBundle = {
  generatedAt: string
  insights: Record<string, InsightResult>
  failed: boolean
}

export type RunOptions = {
  repositories?: string[]
  dataset?: string
  start?: string
  end?: string
  refresh?: boolean
}

export type RunDependencies = {
  openDataset(path: string, repository?: string): Promise<Dataset & { close(): void }>
  collectGit(repositoryPath: string, dataset: Dataset): Promise<unknown>
  fetchPullRequests(
    repository: string,
    existing?: PullRequestRecord[],
    onProgress?: (pullRequests: PullRequestRecord[]) => Promise<void>
  ): Promise<PullRequestRecord[]>
  analyzeCode(dataset: Dataset): Promise<unknown>
  analyzePullRequests(dataset: Dataset, repository: string, start: string, end: string): Promise<unknown>
  analyzeCombinedPullRequests(dataset: Dataset, repositories: string[], start: string, end: string): Promise<unknown>
}

const defaultDependencies: RunDependencies = {
  openDataset: (file, repository) => SqliteDataset.open(file, repository),
  collectGit: collectGitRepository,
  fetchPullRequests: (repository, existing, onProgress) => fetchPullRequestsGraphql(repository, onProgress, existing),
  analyzeCode: analyzeCodeLifecycle,
  analyzePullRequests: analyzePullRequestActivity,
  analyzeCombinedPullRequests: analyzeCombinedPullRequestActivity
}

function resolveInsightDates(insight: ReportInsight, options: RunOptions): ReportInsight {
  if (insight.type !== "pr-activity") return insight
  const start = options.start ?? insight.start
  const end = options.end ?? insight.end
  validateDate(start)
  validateDate(end)
  if (start > end) throw new Error("The PR activity start date must not be after the end date.")
  return { ...insight, start, end }
}

export async function runPlan(
  config: RepoCrumbsConfig,
  options: RunOptions = {},
  dependencies: RunDependencies = defaultDependencies
): Promise<ReportBundle> {
  const repositories = options.repositories ?? config.repositories
  const insights = config.insights.map((insight) => resolveInsightDates(insight, options))
  const needsGit = insights.some((insight) => insight.type === "code-lifecycle")
  if (needsGit && repositories.length !== 1) {
    throw new Error("Group code-lifecycle runs are not supported yet; select one repository.")
  }
  const dataset = await dependencies.openDataset(
    options.dataset ?? config.dataset,
    repositories.length === 1 ? repositories[0] : undefined
  )
  try {
    if (needsGit) await dependencies.collectGit(process.cwd(), dataset)
    const reportInsights: Record<string, InsightResult> = {}
    let failed = false
    for (const insight of insights) {
      const outcomes: InsightResult["repositories"] = []
      if (insight.type === "code-lifecycle") {
        const identity = repositoryIdentity(repositories[0])
        try {
          outcomes.push({ repository: identity.identity, result: await dependencies.analyzeCode(dataset) })
        } catch (error) {
          failed = true
          outcomes.push({ repository: identity.identity, error: error instanceof Error ? error.message : String(error) })
        }
      } else {
        for (const repository of repositories) {
          let identity: ReturnType<typeof repositoryIdentity> | undefined
          try {
            identity = repositoryIdentity(repository)
            if (identity.host.toLowerCase() !== "github.com") {
              throw new Error(`GitHub PR collection does not support host "${identity.host}" yet.`)
            }
            const githubRepository = validateRepository(identity.displayName)
            const existing = options.refresh ? [] : await dataset.pullRequests(githubRepository)
            await dataset.savePullRequestProgress?.(githubRepository, existing)
            const pullRequests = await dependencies.fetchPullRequests(
              githubRepository,
              existing,
              (progress) => dataset.savePullRequestProgress
                ? dataset.savePullRequestProgress(githubRepository, progress)
                : dataset.addPullRequests(githubRepository, progress)
            )
            await dataset.addPullRequests(githubRepository, pullRequests)
            const result = await dependencies.analyzePullRequests(dataset, githubRepository, insight.start, insight.end)
            outcomes.push({ repository: identity.identity, result })
          } catch (error) {
            failed = true
            outcomes.push({
              repository: identity?.identity ?? repository,
              error: error instanceof Error ? error.message : String(error)
            })
          }
        }
      }

      const insightResult: InsightResult = { repositories: outcomes }
      if (insight.type === "pr-activity" && insight.combine) {
        const included = outcomes.filter((outcome) => outcome.result !== undefined).map((outcome) => outcome.repository)
        const excluded = outcomes.filter((outcome) => outcome.error !== undefined).map((outcome) => outcome.repository)
        insightResult.combined = {
          repositories: included,
          excluded,
          ...(included.length
            ? { result: await dependencies.analyzeCombinedPullRequests(dataset, included.map((repo) => repositoryIdentity(repo).displayName), insight.start, insight.end) }
            : {})
        }
      }
      reportInsights[insight.type] = insightResult
    }
    return { generatedAt: new Date().toISOString(), insights: reportInsights, failed }
  } finally {
    dataset.close()
  }
}
