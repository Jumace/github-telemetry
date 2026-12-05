import { analyzeCodeLifecycle } from "./analyze.js"
import { parseCodeLifecycleInsight } from "./config.js"
import { renderCodeLifecycleReport } from "./render.js"
import type { CodeLifecycleInsight, InsightDefinition } from "../types.js"

export const codeLifecycleInsight: InsightDefinition<CodeLifecycleInsight> = {
  type: "code-lifecycle",
  label: "Code lifecycle",
  parseConfig: parseCodeLifecycleInsight,
  applyOverrides: (insight) => insight,
  requiredSources: (insight) => [{
    source: "git-history",
    options: { branches: insight.branches, limit: insight.limit }
  }],
  analyze: (context, _insight, services) => services.analyzeCode(context.dataset),
  render: (result) => renderCodeLifecycleReport(result as Parameters<typeof renderCodeLifecycleReport>[0])
}

export { analyzeCodeLifecycle, renderCodeLifecycleReport }
export type { CodeLifecycleInsight } from "../types.js"
export type { CodeLifecycleReport } from "./analyze.js"
