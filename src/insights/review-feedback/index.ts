import { validateDate } from "../../aggregate.js"
import {
  analyzeCombinedReviewFeedback,
  analyzeReviewFeedback
} from "./analyze.js"
import { parseReviewFeedbackInsight } from "./config.js"
import { renderReviewFeedbackReport } from "./render.js"
import type { InsightDefinition, ReviewFeedbackInsight } from "../types.js"

export const reviewFeedbackInsight: InsightDefinition<ReviewFeedbackInsight> = {
  type: "review-feedback",
  label: "Review feedback",
  parseConfig: parseReviewFeedbackInsight,
  applyOverrides: (insight, overrides) => {
    const start = overrides.start ?? insight.start
    const end = overrides.end ?? insight.end
    validateDate(start)
    validateDate(end)
    if (start > end) throw new Error("The review-feedback start date must not be after the end date.")
    return { ...insight, start, end }
  },
  requiredSources: () => [{ source: "github-pull-requests" }],
  analyze: (context, insight, services) =>
    services.analyzeReviewFeedback(context.dataset, context.repository.displayName, insight.start, insight.end),
  combine: (context, insight, repositories, services) =>
    services.analyzeCombinedReviewFeedback(context.dataset, repositories, insight.start, insight.end),
  shouldCombine: (insight) => insight.combine === true,
  render: (result) => renderReviewFeedbackReport(result as Parameters<typeof renderReviewFeedbackReport>[0])
}

export { analyzeCombinedReviewFeedback, analyzeReviewFeedback, renderReviewFeedbackReport }
export type { ReviewFeedbackInsight } from "../types.js"
export type {
  FirstHumanApprovalLatency,
  FirstHumanReviewLatency,
  ReviewFeedbackReport,
  ReviewLatency
} from "./analyze.js"
