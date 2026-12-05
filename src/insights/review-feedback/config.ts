import { validateDate } from "../../aggregate.js"
import { checkInsightKeys, insightConfigObject, insightString } from "../config-utils.js"
import type { ReviewFeedbackInsight } from "../types.js"

export function parseReviewFeedbackInsight(value: unknown, label: string): ReviewFeedbackInsight {
  const insight = insightConfigObject(value, label)
  checkInsightKeys(insight, ["type", "start", "end", "combine"], label)
  const start = insightString(insight.start, `${label}.start`)
  const end = insightString(insight.end, `${label}.end`)
  validateDate(start)
  validateDate(end)
  if (start > end) throw new Error(`${label}.start must not be after ${label}.end.`)
  if (insight.combine !== undefined && typeof insight.combine !== "boolean") {
    throw new Error(`${label}.combine must be a boolean.`)
  }
  return {
    type: "review-feedback",
    start,
    end,
    ...(insight.combine === undefined ? {} : { combine: insight.combine })
  }
}
