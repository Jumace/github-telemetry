import type { Dataset } from "../domain/history.js"
import type { RepositoryIdentity } from "../domain/repository.js"

export type CodeLifecycleInsight = {
  type: "code-lifecycle"
  branches?: "default" | "all" | string[]
  limit?: number
}

export type GitHistoryOptions = {
  branches?: "default" | "all" | string[]
  limit?: number
}

export type PullRequestActivityInsight = {
  type: "pr-activity"
  start: string
  end: string
  combine?: boolean
}

export type PullRequestFlowInsight = {
  type: "pr-flow"
  start: string
  end: string
  combine?: boolean
}

export type ReviewFeedbackInsight = {
  type: "review-feedback"
  start: string
  end: string
  combine?: boolean
}

export type CodeHotspotsInsight = {
  type: "code-hotspots"
} & GitHistoryOptions

export type ReportInsight =
  | CodeLifecycleInsight
  | PullRequestActivityInsight
  | PullRequestFlowInsight
  | ReviewFeedbackInsight
  | CodeHotspotsInsight

export type InsightSourceRequest =
  | { source: "git-history"; options: GitHistoryOptions }
  | { source: "github-pull-requests" }

export type InsightContext = {
  dataset: Dataset
  repository: RepositoryIdentity
  repositoryLocator: string
  datasetPath: string
  refresh: boolean
}

export type InsightAnalysisServices = {
  analyzeCode(dataset: Dataset): Promise<unknown>
  analyzePullRequests(dataset: Dataset, repository: string, start: string, end: string): Promise<unknown>
  analyzeCombinedPullRequests(dataset: Dataset, repositories: string[], start: string, end: string): Promise<unknown>
  analyzePullRequestFlow(dataset: Dataset, repository: string, start: string, end: string): Promise<unknown>
  analyzeCombinedPullRequestFlow(dataset: Dataset, repositories: string[], start: string, end: string): Promise<unknown>
  analyzeReviewFeedback(dataset: Dataset, repository: string, start: string, end: string): Promise<unknown>
  analyzeCombinedReviewFeedback(dataset: Dataset, repositories: string[], start: string, end: string): Promise<unknown>
  analyzeCodeHotspots(dataset: Dataset, repository: string): Promise<unknown>
}

export type InsightRunOverrides = { start?: string; end?: string }

export type InsightDefinition<TInsight extends ReportInsight> = {
  type: TInsight["type"]
  label: string
  parseConfig(value: unknown, label: string): TInsight
  applyOverrides(insight: TInsight, overrides: InsightRunOverrides): TInsight
  requiredSources(insight: TInsight): InsightSourceRequest[]
  analyze(context: InsightContext, insight: TInsight, services: InsightAnalysisServices): Promise<unknown>
  combine?(
    context: Omit<InsightContext, "repository" | "repositoryLocator">,
    insight: TInsight,
    repositories: string[],
    services: InsightAnalysisServices
  ): Promise<unknown>
  shouldCombine?(insight: TInsight): boolean
  render(result: unknown): string
}

export function isInsightDefinition<TInsight extends ReportInsight>(
  definition: InsightDefinition<TInsight>
): InsightDefinition<ReportInsight> {
  return definition as unknown as InsightDefinition<ReportInsight>
}
