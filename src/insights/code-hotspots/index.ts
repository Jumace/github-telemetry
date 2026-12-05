import { analyzeCodeHotspots } from "./analyze.js"
import { parseCodeHotspotsInsight } from "./config.js"
import { renderCodeHotspotsReport } from "./render.js"
import type { CodeHotspotsInsight, InsightDefinition } from "../types.js"

export const codeHotspotsInsight: InsightDefinition<CodeHotspotsInsight> = {
  type: "code-hotspots",
  label: "Code hotspots",
  parseConfig: parseCodeHotspotsInsight,
  applyOverrides: (insight) => insight,
  requiredSources: (insight) => [{
    source: "git-history",
    options: { branches: insight.branches, limit: insight.limit }
  }],
  analyze: (context, _insight, services) =>
    services.analyzeCodeHotspots(context.dataset, context.repository.displayName),
  render: (result) => renderCodeHotspotsReport(result as Parameters<typeof renderCodeHotspotsReport>[0])
}

export { analyzeCodeHotspots, renderCodeHotspotsReport }
export type { CodeHotspotsInsight } from "../types.js"
export type { CodeHotspotsReport, Hotspot } from "./analyze.js"
