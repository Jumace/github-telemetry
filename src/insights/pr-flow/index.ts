import { analyzeCombinedPullRequestFlow, analyzePullRequestFlow } from "./analyze.js"
import { parsePullRequestFlowInsight } from "./config.js"
import { renderPullRequestFlowReport } from "./render.js"
import { validateDate } from "../../aggregate.js"
import type { InsightDefinition, PullRequestFlowInsight } from "../types.js"

export const pullRequestFlowInsight: InsightDefinition<PullRequestFlowInsight> = {
  type: "pr-flow",
  label: "PR flow",
  parseConfig: parsePullRequestFlowInsight,
  applyOverrides: (insight, overrides) => {
    const start = overrides.start ?? insight.start
    const end = overrides.end ?? insight.end
    validateDate(start)
    validateDate(end)
    if (start > end) throw new Error("The PR flow start date must not be after the end date.")
    return { ...insight, start, end }
  },
  requiredSources: () => [{ source: "github-pull-requests" }],
  analyze: (context, insight, services) =>
    services.analyzePullRequestFlow(context.dataset, context.repository.displayName, insight.start, insight.end),
  combine: (context, insight, repositories, services) =>
    services.analyzeCombinedPullRequestFlow(context.dataset, repositories, insight.start, insight.end),
  shouldCombine: (insight) => insight.combine === true,
  render: (result) => renderPullRequestFlowReport(result as Parameters<typeof renderPullRequestFlowReport>[0])
}

export { analyzeCombinedPullRequestFlow, analyzePullRequestFlow, renderPullRequestFlowReport }
export type { PullRequestFlowInsight } from "../types.js"
export type { PullRequestFlowReport } from "./analyze.js"
