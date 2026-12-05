import type { ReportBundle } from "../run-plan.js"
import type { CodeLifecycleReport } from "../analysis/code-lifecycle.js"
import type { ReportData } from "../model.js"
import { renderCodeLifecycleReport } from "./code-lifecycle.js"
import { renderReport } from "../report.js"

function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

export function renderReportBundle(bundle: ReportBundle): string {
  const sections = Object.entries(bundle.insights).map(([name, insight]) => {
    const renderInsight = (repository: string, result: unknown): string => {
      const html = name === "code-lifecycle"
        ? renderCodeLifecycleReport(result as CodeLifecycleReport)
        : name === "pr-activity"
          ? renderReport(result as ReportData)
          : null
      if (html === null) throw new Error(`HTML rendering is not supported for "${name}".`)
      return `<h3>${escapeAttribute(repository)}</h3><iframe title="${escapeAttribute(`${name} for ${repository}`)}" srcdoc="${escapeAttribute(html)}"></iframe>`
    }
    const rendered = insight.repositories.map(({ repository, result, error }) =>
      error
        ? `<div class="error"><h3>${escapeAttribute(repository)}</h3><p>${escapeAttribute(error)}</p></div>`
        : renderInsight(repository, result)
    ).join("\n")
    const combinedNote = insight.combined
      ? `<p class="combined">Combined result includes ${insight.combined.repositories.map(escapeAttribute).join(", ") || "no repositories"}; excluded: ${insight.combined.excluded.map(escapeAttribute).join(", ") || "none"}.</p>${insight.combined.result === undefined ? "" : renderInsight("Combined", insight.combined.result)}`
      : ""
    return `<section><h2>${escapeAttribute(name)}</h2>${combinedNote}${rendered}</section>`
  }).join("\n")

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>RepoCrumbs report</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #101318; color: #edf1f5; }
    body { max-width: 1440px; margin: 0 auto; padding: 32px 20px 64px; }
    h1 { margin-bottom: 4px; } .muted, .combined { color: #9ca8b5; } .error { padding: 16px; border: 1px solid #a33; border-radius: 8px; color: #ffb4b4; }
    section { margin-top: 32px; } iframe { display: block; width: 100%; min-height: 900px; border: 1px solid #303b47; border-radius: 10px; background: #101318; }
  </style>
</head>
<body>
  <h1>RepoCrumbs report</h1>
  <div class="muted">Generated ${escapeAttribute(bundle.generatedAt)}</div>
  ${sections}
</body>
</html>`
}
