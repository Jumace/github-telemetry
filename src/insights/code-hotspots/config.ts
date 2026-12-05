import { parseGitHistoryOptions } from "../git-history-config.js"
import type { CodeHotspotsInsight } from "../types.js"

export function parseCodeHotspotsInsight(value: unknown, label: string): CodeHotspotsInsight {
  return { type: "code-hotspots", ...parseGitHistoryOptions(value, label) }
}
