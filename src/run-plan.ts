import { analyzeCodeLifecycle } from "./insights/code-lifecycle/analyze.js"
import { analyzeCombinedPullRequestActivity, analyzePullRequestActivity } from "./insights/pr-activity/analyze.js"
import { collectSource } from "./collection/source-registry.js"
import type { SourceCollectionServices } from "./collection/source-registry.js"
import type { RepoCrumbsConfig } from "./config.js"
import { insightDefinition, applyInsightOverrides } from "./insights/registry.js"
import type { InsightAnalysisServices } from "./insights/types.js"
import { SqliteDataset } from "./dataset/sqlite.js"
import type { Dataset } from "./domain/history.js"
import { fetchPullRequestsGraphql } from "./github.js"
import { collectRepositoryGitHistory } from "./collection/remote-git.js"
import { repositoryIdentity } from "./domain/repository.js"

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

export type RunDependencies = SourceCollectionServices & InsightAnalysisServices & {
  openDataset(path: string, repository?: string): Promise<Dataset & { close(): void }>
}

const defaultDependencies: RunDependencies = {
  openDataset: (file, repository) => SqliteDataset.open(file, repository),
  collectGitHistory: (repository, datasetPath, dataset, options, checkoutPath, allowUnconfiguredLocalCheckout) =>
    collectRepositoryGitHistory(datasetPath, repository, dataset, options, checkoutPath, allowUnconfiguredLocalCheckout),
  fetchPullRequests: (repository, existing, onProgress) => fetchPullRequestsGraphql(repository, onProgress, existing),
  analyzeCode: analyzeCodeLifecycle,
  analyzePullRequests: analyzePullRequestActivity,
  analyzeCombinedPullRequests: analyzeCombinedPullRequestActivity
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export async function runPlan(
  config: RepoCrumbsConfig,
  options: RunOptions = {},
  dependencies: RunDependencies = defaultDependencies
): Promise<ReportBundle> {
  const repositories = options.repositories ?? config.repositories
  const insights = config.insights.map((insight) => applyInsightOverrides(insight, options))
  const datasetPath = options.dataset ?? config.dataset
  const dataset = await dependencies.openDataset(datasetPath, repositories.length === 1 ? repositories[0] : undefined)
  const analysisServices: InsightAnalysisServices = dependencies
  try {
    const reportInsights: Record<string, InsightResult> = {}
    let failed = false
    for (const insight of insights) {
      const definition = insightDefinition(insight)
      const outcomes: InsightResult["repositories"] = []
      for (const repositoryLocator of repositories) {
        let identity: ReturnType<typeof repositoryIdentity> | undefined
        let scopedDataset: Dataset & { close(): void } = dataset
        let closeScopedDataset = false
        try {
          identity = repositoryIdentity(repositoryLocator)
          if (repositories.length > 1 && insight.type === "code-lifecycle") {
            scopedDataset = await dependencies.openDataset(datasetPath, repositoryLocator)
            closeScopedDataset = true
          }
          for (const source of definition.requiredSources(insight)) {
            await collectSource(source, {
              repository: identity,
              repositoryLocator,
              datasetPath,
              dataset: scopedDataset,
              refresh: options.refresh ?? false,
              checkoutPath: process.cwd(),
              allowUnconfiguredLocalCheckout: repositories.length === 1
            }, dependencies)
          }
          outcomes.push({
            repository: identity.identity,
            result: await definition.analyze({
              dataset: scopedDataset,
              repository: identity,
              repositoryLocator,
              datasetPath,
              refresh: options.refresh ?? false
            }, insight, analysisServices)
          })
        } catch (error) {
          failed = true
          outcomes.push({
            repository: identity?.identity ?? repositoryLocator,
            error: errorMessage(error)
          })
        } finally {
          if (closeScopedDataset) scopedDataset.close()
        }
      }

      const insightResult: InsightResult = { repositories: outcomes }
      if (definition.combine && definition.shouldCombine?.(insight)) {
        const included = outcomes.filter((outcome) => outcome.result !== undefined).map((outcome) => outcome.repository)
        const excluded = outcomes.filter((outcome) => outcome.error !== undefined).map((outcome) => outcome.repository)
        insightResult.combined = {
          repositories: included,
          excluded,
          ...(included.length
            ? {
                result: await definition.combine(
                  { dataset, datasetPath, refresh: options.refresh ?? false },
                  insight,
                  included.map((repo) => repositoryIdentity(repo).displayName),
                  analysisServices
                )
              }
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
