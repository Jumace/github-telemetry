import { describe, expect, test } from "vitest"

import { renderReport } from "../src/report.js"

describe("renderReport", () => {
  test("emits executable chart JavaScript", () => {
    const html = renderReport({
      repository: "owner/repo",
      start: "2026-01-01",
      end: "2026-01-01",
      generatedAt: "2026-01-01T00:00:00.000Z",
      points: [{ date: "2026-01-01", created: 1, createdByBots: 0, open: 1, comments: 2, botComments: 0, newComments: 1, newBotComments: 0 }]
    })

    expect(html).toContain("'<line class=\"grid\"")
    expect(html).not.toContain('"<line class="grid"')
    expect(html).toContain('render(); window.addEventListener("resize", render);')
    expect(html).toContain('id="from-date"')
    expect(html).toContain('id="to-date"')
    expect(html).toContain("PR count")
    expect(html).toContain("comment count")
    expect(html).toContain(".dot.created { background: #6ee7b7; }")
    expect(html).toContain(".dot.open { background: #60a5fa; }")
    expect(html).toContain(".dot.comments { background: #fbbf24; }")
    expect(html).toContain(".dot.new-comments { background: #f472b6; }")
    expect(html).toContain('class="axis-label"')
    expect(html).toContain('class="point ')
    expect(html).toContain("fill-opacity: .72")
    expect(html).toContain("stroke: #9ca8b5")
    expect(html).toContain("const showMarkers = rangeEnd <= markerCutoff.getTime();")
    expect(html).toContain(".points-hidden .point")
    expect(html).toContain("chart.setAttribute('class', showMarkers ? '' : 'points-hidden')")
    expect(html).toContain('class="tooltip"')
    expect(html).toContain("tooltip-row")
    expect(html).toContain("<details class=\"daily-table\"><summary>Show daily data table")
    expect(html).toContain('<tbody id="table-body"></tbody>')
    expect(html).toContain("if (tableDetails.open)")
  })
})
