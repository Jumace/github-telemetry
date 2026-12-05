import { validateDate } from "../../aggregate.js"
import { insightConfigObject, checkInsightKeys, insightString } from "../config-utils.js"
import type { PullRequestActivityInsight } from "../types.js"

export function parsePullRequestActivityInsight(value: unknown, label: string): PullRequestActivityInsight {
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
    type: "pr-activity",
    start,
    end,
    ...(insight.combine === undefined ? {} : { combine: insight.combine })
  }
}
