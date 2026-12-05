import { describe, expect, test } from "vitest"

import { renderReportBundle } from "../src/render/report-bundle.js"
import type { ReportBundle } from "../src/run-plan.js"

const emptyMetrics = {
  population: 0,
  timeToFirstChangeDays: { count: 0, median: null, p75: null, p90: null },
  changedWithinDays: {
    "1": { eligible: 0, changed: 0, rate: null },
    "7": { eligible: 0, changed: 0, rate: null },
    "30": { eligible: 0, changed: 0, rate: null },
    "90": { eligible: 0, changed: 0, rate: null }
  },
  survivalDays: {
    "1": { eligible: 0, surviving: 0, rate: null },
    "7": { eligible: 0, surviving: 0, rate: null },
    "30": { eligible: 0, surviving: 0, rate: null },
    "90": { eligible: 0, surviving: 0, rate: null }
  },
  revisionCounts: { "0": 0, "1": 0, "2": 0, "3+": 0 },
  averageRevisions: 0
}

describe("renderReportBundle", () => {
  test("composes selected insights and repository results into accessible navigable tabs", () => {
    const report: ReportBundle = {
      generatedAt: "2026-12-05T12:00:00.000Z",
      failed: false,
      insights: {
        "pr-activity": {
          repositories: [
            {
              repository: "github.com/example/one",
              result: {
                repository: "example/one",
                start: "2026-01-01",
                end: "2026-01-02",
                generatedAt: "2026-12-05T12:00:00.000Z",
                points: [{
                  date: "2026-01-01",
                  created: 1,
                  createdByBots: 0,
                  open: 1,
                  comments: 0,
                  botComments: 0,
                  newComments: 0,
                  newBotComments: 0
                }]
              }
            },
            { repository: "github.com/example/two", error: "API unavailable" }
          ],
          combined: {
            repositories: ["github.com/example/one"],
            excluded: ["github.com/example/two"],
            result: {
              repository: "Combined",
              start: "2026-01-01",
              end: "2026-01-02",
              generatedAt: "2026-12-05T12:00:00.000Z",
              points: []
            }
          }
        },
        "code-lifecycle": {
          repositories: [{
            repository: "github.com/example/one",
            result: {
              asOf: null,
              windowsDays: [1, 7, 30, 90],
              lines: { overall: emptyMetrics, byIntroductionMonth: [], byDirectory: [] },
              functions: { overall: emptyMetrics, byIntroductionMonth: [], byDirectory: [] }
            }
          }]
        }
      }
    }

    const html = renderReportBundle(report)

    expect(html).toContain('role="tablist" aria-label="Report insights"')
    expect(html).toContain('aria-controls="insight-panel-0"')
    expect(html).toContain(">PR activity</button>")
    expect(html).toContain(">Code lifecycle</button>")
    expect(html).toContain(">Combined</button>")
    expect(html).toContain("github.com/example/one")
    expect(html).toContain("Collection failed")
    expect(html).toContain("Combined result includes github.com/example/one")
    expect(html).toContain('title="PR activity: Combined"')
    expect(html).toContain('title="Code lifecycle: github.com/example/one"')
    expect(html).toContain("ArrowRight")
    expect(html).toContain("new ResizeObserver(resize)")
    expect(html).toContain("Show daily data table")
    expect(html).not.toContain("min-height: 900px")
  })
})
