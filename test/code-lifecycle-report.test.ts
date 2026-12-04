import { describe, expect, test } from "vitest"

import { renderCodeLifecycleReport } from "../src/render/code-lifecycle.js"
import type { CodeLifecycleReport, LifecycleMetrics } from "../src/analysis/code-lifecycle.js"

const metrics: LifecycleMetrics = {
  population: 12,
  timeToFirstChangeDays: { count: 8, median: 5.5, p75: 12, p90: 30 },
  changedWithinDays: {
    "1": { eligible: 10, changed: 2, rate: 0.2 },
    "7": { eligible: 8, changed: 4, rate: 0.5 },
    "30": { eligible: 4, changed: 3, rate: 0.75 },
    "90": { eligible: 0, changed: 0, rate: null }
  },
  survivalDays: {
    "1": { eligible: 10, surviving: 9, rate: 0.9 },
    "7": { eligible: 8, surviving: 6, rate: 0.75 },
    "30": { eligible: 4, surviving: 2, rate: 0.5 },
    "90": { eligible: 0, surviving: 0, rate: null }
  },
  revisionCounts: { "0": 4, "1": 5, "2": 2, "3+": 1 },
  averageRevisions: 1.25
}

const report: CodeLifecycleReport = {
  asOf: "2026-04-01T00:00:00.000Z",
  windowsDays: [1, 7, 30, 90],
  lines: { overall: metrics, byIntroductionMonth: [], byDirectory: [] },
  functions: {
    overall: metrics,
    byIntroductionMonth: [{ group: "<script>alert(1)</script>", metrics }],
    byDirectory: [{ group: "src/parser", metrics }]
  }
}

describe("renderCodeLifecycleReport", () => {
  test("renders lifecycle summaries and escapes data labels", () => {
    const html = renderCodeLifecycleReport(report)

    expect(html).toContain("<title>RepoCrumbs: Code lifecycle analysis</title>")
    expect(html).toContain("Median time to first change")
    expect(html).toContain("Revision frequency")
    expect(html).toContain("<h4>7 days</h4>")
    expect(html).toContain("src/parser")
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;")
    expect(html).not.toContain("<script>alert(1)</script>")
    expect(html).toContain('aria-label="Surviving: 50%"')
  })
})
