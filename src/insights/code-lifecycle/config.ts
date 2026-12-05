import { parseGitHistoryOptions } from "../git-history-config.js"
import type { CodeLifecycleInsight } from "../types.js"

export function parseCodeLifecycleInsight(value: unknown, label: string): CodeLifecycleInsight {
  const history = parseGitHistoryOptions(value, label)
  return {
    type: "code-lifecycle",
    ...history
  }
}
