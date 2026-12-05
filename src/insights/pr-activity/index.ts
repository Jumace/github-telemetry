import { analyzeCombinedPullRequestActivity, analyzePullRequestActivity } from "./analyze.js"
import { parsePullRequestActivityInsight } from "./config.js"
import { renderReport } from "./render.js"
import { validateDate } from "../../aggregate.js"
import type { InsightDefinition, PullRequestActivityInsight } from "../types.js"

export const pullRequestActivityInsight: InsightDefinition<PullRequestActivityInsight> = {
  type: "pr-activity",
  label: "PR activity",
  parseConfig: parsePullRequestActivityInsight,
  applyOverrides: (insight, overrides) => {
    const start = overrides.start ?? insight.start
    const end = overrides.end ?? insight.end
    validateDate(start)
    validateDate(end)
    if (start > end) throw new Error("The PR activity start date must not be after the end date.")
    return { ...insight, start, end }
  },
  requiredSources: () => [{ source: "github-pull-requests" }],
  analyze: (context, insight, services) =>
    services.analyzePullRequests(context.dataset, context.repository.displayName, insight.start, insight.end),
  combine: (context, insight, repositories, services) =>
    services.analyzeCombinedPullRequests(context.dataset, repositories, insight.start, insight.end),
  shouldCombine: (insight) => insight.combine === true,
  render: (result) => renderReport(result as Parameters<typeof renderReport>[0])
}

export { analyzeCombinedPullRequestActivity, analyzePullRequestActivity, renderReport }
export type { PullRequestActivityInsight } from "../types.js"
