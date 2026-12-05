import type { ReportBundle } from "../run-plan.js"
import { insightLabel, renderInsightResult } from "../insights/registry.js"
import type { ReportInsight } from "../insights/types.js"

function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function insightType(name: string): ReportInsight["type"] {
  if (
    name === "code-lifecycle" || name === "code-hotspots" || name === "pr-activity" ||
    name === "pr-flow" || name === "review-feedback"
  ) return name
  throw new Error(`HTML rendering is not supported for "${name}".`)
}

export function renderReportBundle(bundle: ReportBundle): string {
  const entries = Object.entries(bundle.insights)
  const sections = entries.map(([name, insight], insightIndex) => {
    const type = insightType(name)
    const label = insightLabel(type)
    const panelId = `insight-panel-${insightIndex}`
    const views: Array<{
      label: string
      result?: unknown
      error?: string
      note?: string
    }> = []

    if (insight.combined) {
      views.push({
        label: "Combined",
        result: insight.combined.result,
        note: `Combined result includes ${insight.combined.repositories.join(", ") || "no repositories"}; excluded: ${insight.combined.excluded.join(", ") || "none"}.`
      })
    }
    for (const outcome of insight.repositories) {
      views.push({ label: outcome.repository, result: outcome.result, error: outcome.error })
    }

    const resultTabs = views.map((view, viewIndex) => {
      const resultPanelId = `result-panel-${insightIndex}-${viewIndex}`
      const selected = viewIndex === 0
      return `<button class="result-tab" id="result-tab-${insightIndex}-${viewIndex}" type="button" role="tab" aria-selected="${selected}" aria-controls="${resultPanelId}" tabindex="${selected ? "0" : "-1"}">${escapeAttribute(view.label)}</button>`
    }).join("")

    const resultPanels = views.map((view, viewIndex) => {
      const selected = viewIndex === 0
      const note = view.note
        ? `<p class="combined-note">${escapeAttribute(view.note)}</p>`
        : ""
      let content: string
      if (view.error) {
        content = `<div class="error"><strong>Collection failed</strong><p>${escapeAttribute(view.error)}</p></div>`
      } else if (view.result === undefined) {
        content = `<p class="empty">No result was produced.</p>`
      } else {
        const html = renderInsightResult(type, view.result)
        content = `<iframe class="report-frame" title="${escapeAttribute(`${label}: ${view.label}`)}" srcdoc="${escapeAttribute(html)}"></iframe>`
      }
      return `<section class="result-panel" id="result-panel-${insightIndex}-${viewIndex}" role="tabpanel" aria-labelledby="result-tab-${insightIndex}-${viewIndex}"${selected ? "" : " hidden"}>${note}${content}</section>`
    }).join("\n")

    const selected = insightIndex === 0
    return `<section class="insight-panel" id="${panelId}" role="tabpanel" aria-labelledby="insight-tab-${insightIndex}"${selected ? "" : " hidden"}>
      <h2>${escapeAttribute(label)}</h2>
      <div class="result-tabs" role="tablist" aria-label="${escapeAttribute(`${label} repository results`)}">${resultTabs}</div>
      ${resultPanels}
    </section>`
  }).join("\n")

  const insightTabs = entries.map(([name], index) => {
    const selected = index === 0
    return `<button class="insight-tab" id="insight-tab-${index}" type="button" role="tab" aria-selected="${selected}" aria-controls="insight-panel-${index}" tabindex="${selected ? "0" : "-1"}">${escapeAttribute(insightLabel(insightType(name)))}</button>`
  }).join("")

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>RepoCrumbs report</title>
  <style>
    :root {
      color-scheme: dark;
      font-family: Inter, ui-sans-serif, system-ui, sans-serif;
      background: #101318;
      color: #edf1f5;
      --surface: #171d25;
      --surface-raised: #202833;
      --border: #384452;
      --muted: #aab5c2;
      --accent: #91c8ff;
    }
    * { box-sizing: border-box; }
    body { max-width: 1440px; margin: 0 auto; padding: clamp(1rem, 3vw, 2rem); }
    h1 { margin: 0; font-size: clamp(1.8rem, 4vw, 2.6rem); letter-spacing: -.035em; }
    h2 { margin: 0 0 1rem; font-size: clamp(1.35rem, 3vw, 1.8rem); }
    .report-header { margin-bottom: 1.5rem; }
    .muted, .combined-note { color: var(--muted); }
    .tab-list { display: flex; flex-wrap: wrap; gap: .5rem; padding: .25rem 0 1rem; border-bottom: 1px solid var(--border); }
    .insight-tabs { margin-bottom: 1.5rem; }
    .result-tabs { display: flex; flex-wrap: wrap; gap: .5rem; margin: 0 0 1rem; }
    .insight-tab, .result-tab {
      flex: 0 0 auto; border: 1px solid var(--border); border-radius: .65rem; background: var(--surface);
      color: var(--muted); padding: .65rem .9rem; font: inherit; cursor: pointer;
    }
    .insight-tab[aria-selected="true"], .result-tab[aria-selected="true"] {
      background: var(--surface-raised); color: #fff; border-color: var(--accent);
    }
    :focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
    .insight-panel { min-width: 0; }
    .result-panel { min-width: 0; }
    .report-frame { display: block; width: 100%; height: 36rem; border: 1px solid var(--border); border-radius: .75rem; background: #101318; }
    .combined-note { margin: 0 0 .75rem; font-size: .9rem; }
    .error, .empty { padding: 1rem; border: 1px solid #a94747; border-radius: .75rem; color: #ffc1c1; background: #28191b; }
    .error p { margin-bottom: 0; overflow-wrap: anywhere; }
    .empty { border-color: var(--border); color: var(--muted); background: var(--surface); }
    [hidden] { display: none !important; }
    @media (max-width: 600px) {
      body { padding: 1rem .75rem; }
      .insight-tab, .result-tab { padding: .6rem .75rem; }
    }
    @media (prefers-reduced-motion: no-preference) {
      .insight-panel { animation: panel-in .16s ease-out; }
      @keyframes panel-in { from { opacity: .75; } to { opacity: 1; } }
    }
  </style>
</head>
<body>
  <header class="report-header">
    <h1>RepoCrumbs report</h1>
    <div class="muted">Generated ${escapeAttribute(bundle.generatedAt)} · ${entries.length} insight${entries.length === 1 ? "" : "s"}</div>
  </header>
  <nav class="tab-list insight-tabs" role="tablist" aria-label="Report insights">${insightTabs}</nav>
  <main>${sections}</main>
  <script>
    function selectTab(tab, tabs) {
      tabs.forEach((item) => {
        const selected = item === tab;
        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;
        document.getElementById(item.getAttribute("aria-controls")).hidden = !selected;
      });
      const panel = document.getElementById(tab.getAttribute("aria-controls"));
      panel.querySelectorAll(".report-frame").forEach(resizeFrame);
    }
    function resizeFrame(frame) {
      try {
        const child = frame.contentDocument;
        if (!child || !child.documentElement) return;
        const resize = () => {
          frame.style.height = Math.max(480, child.documentElement.scrollHeight + 8) + "px";
          frame.contentWindow.dispatchEvent(new Event("resize"));
        };
        resize();
        if (!frame.dataset.observed) {
          frame.dataset.observed = "true";
          new ResizeObserver(resize).observe(child.documentElement);
          child.fonts?.ready.then(resize);
          frame.addEventListener("load", resize);
        }
      } catch {
        frame.style.height = "36rem";
      }
    }
    document.querySelectorAll('[role="tablist"]').forEach((list) => {
      const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
      list.addEventListener("click", (event) => {
        const tab = event.target.closest('[role="tab"]');
        if (tab) selectTab(tab, tabs);
      });
      list.addEventListener("keydown", (event) => {
        const current = tabs.indexOf(document.activeElement);
        let next = current;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (current + 1) % tabs.length;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (current - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        else return;
        event.preventDefault();
        tabs[next].focus();
        selectTab(tabs[next], tabs);
      });
    });
    document.querySelectorAll(".report-frame").forEach((frame) => {
      frame.addEventListener("load", () => resizeFrame(frame));
      if (frame.contentDocument?.readyState === "complete") resizeFrame(frame);
    });
  </script>
</body>
</html>`
}
