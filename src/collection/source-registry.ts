import type { Dataset, PullRequestRecord } from "../domain/history.js"
import type { RepositoryIdentity } from "../domain/repository.js"
import type { InsightSourceRequest } from "../insights/types.js"
import type { CodeLifecycleInsight } from "../insights/types.js"
import { validateRepository } from "../github.js"

export type SourceCollectionContext = {
  repository: RepositoryIdentity
  repositoryLocator: string
  datasetPath: string
  dataset: Dataset
  refresh: boolean
  checkoutPath: string
  allowUnconfiguredLocalCheckout: boolean
}

export type SourceCollectionServices = {
  collectGitHistory(
    repository: string,
    datasetPath: string,
    dataset: Dataset,
    options: Pick<CodeLifecycleInsight, "branches" | "limit">,
    checkoutPath: string,
    allowUnconfiguredLocalCheckout: boolean
  ): Promise<unknown>
  fetchPullRequests(
    repository: string,
    existing?: PullRequestRecord[],
    onProgress?: (pullRequests: PullRequestRecord[]) => Promise<void>
  ): Promise<PullRequestRecord[]>
}

export async function collectSource(
  request: InsightSourceRequest,
  context: SourceCollectionContext,
  services: SourceCollectionServices
): Promise<void> {
  if (request.source === "git-history") {
    await services.collectGitHistory(
      context.repositoryLocator,
      context.datasetPath,
      context.dataset,
      request.options,
      context.checkoutPath,
      context.allowUnconfiguredLocalCheckout
    )
    return
  }

  if (context.repository.host.toLowerCase() !== "github.com") {
    throw new Error(`GitHub PR collection does not support host "${context.repository.host}" yet.`)
  }
  const repository = validateRepository(context.repository.displayName)
  const existing = context.refresh ? [] : await context.dataset.pullRequests(repository)
  await context.dataset.savePullRequestProgress?.(repository, existing)
  const pullRequests = await services.fetchPullRequests(
    repository,
    existing,
    (progress) => context.dataset.savePullRequestProgress
      ? context.dataset.savePullRequestProgress(repository, progress)
      : context.dataset.addPullRequests(repository, progress)
  )
  await context.dataset.addPullRequests(repository, pullRequests)
}
