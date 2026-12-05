import { insightConfigObject, checkInsightKeys, insightString } from "../config-utils.js"
import type { CodeLifecycleInsight } from "../types.js"

export function parseCodeLifecycleInsight(value: unknown, label: string): CodeLifecycleInsight {
  const insight = insightConfigObject(value, label)
  checkInsightKeys(insight, ["type", "branches", "limit"], label)
  let branches: CodeLifecycleInsight["branches"]
  if (insight.branches !== undefined) {
    if (insight.branches === "default" || insight.branches === "all") {
      branches = insight.branches
    } else if (Array.isArray(insight.branches) && insight.branches.length > 0) {
      branches = insight.branches.map((branch, branchIndex) =>
        insightString(branch, `${label}.branches[${branchIndex}]`)
      )
      if (new Set(branches).size !== branches.length) throw new Error(`${label}.branches cannot contain duplicate names.`)
    } else {
      throw new Error(`${label}.branches must be "default", "all", or a non-empty list of branch names.`)
    }
  }
  if (insight.limit !== undefined && (!Number.isSafeInteger(insight.limit) || Number(insight.limit) < 1)) {
    throw new Error(`${label}.limit must be a positive integer.`)
  }
  return {
    type: "code-lifecycle",
    ...(branches === undefined ? {} : { branches }),
    ...(insight.limit === undefined ? {} : { limit: insight.limit as number })
  }
}
