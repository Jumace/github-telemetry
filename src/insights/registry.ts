import { codeLifecycleInsight } from "./code-lifecycle/index.js"
import { codeHotspotsInsight } from "./code-hotspots/index.js"
import { pullRequestActivityInsight } from "./pr-activity/index.js"
import { pullRequestFlowInsight } from "./pr-flow/index.js"
import { reviewFeedbackInsight } from "./review-feedback/index.js"
import type { InsightDefinition, ReportInsight } from "./types.js"

export const insights: Record<ReportInsight["type"], InsightDefinition<ReportInsight>> = {
  "code-lifecycle": codeLifecycleInsight as InsightDefinition<ReportInsight>,
  "code-hotspots": codeHotspotsInsight as InsightDefinition<ReportInsight>,
  "pr-activity": pullRequestActivityInsight as InsightDefinition<ReportInsight>,
  "pr-flow": pullRequestFlowInsight as InsightDefinition<ReportInsight>,
  "review-feedback": reviewFeedbackInsight as InsightDefinition<ReportInsight>
}

export function parseInsightConfig(value: unknown, label: string): ReportInsight {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`)
  }
  const type = (value as { type?: unknown }).type
  if (typeof type !== "string" || !(type in insights)) {
    throw new Error(`${label}.type must be one of: ${Object.keys(insights).join(", ")}.`)
  }
  return insights[type as ReportInsight["type"]].parseConfig(value, label)
}

export function insightDefinition(insight: ReportInsight): InsightDefinition<ReportInsight> {
  return insights[insight.type]
}

export function applyInsightOverrides(insight: ReportInsight, overrides: { start?: string; end?: string }): ReportInsight {
  return insightDefinition(insight).applyOverrides(insight, overrides)
}

export function renderInsightResult(type: ReportInsight["type"], result: unknown): string {
  return insights[type].render(result)
}

export function insightLabel(type: ReportInsight["type"]): string {
  return insights[type].label
}
