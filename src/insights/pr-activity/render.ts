import type { ReportData } from "../../model.js"

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
}

export function renderReport(data: ReportData): string {
  const title = `RepoCrumbs: GitHub PR activity for ${data.repository}`
  const json = JSON.stringify(data).replaceAll("</", "<\\/")
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #101318; color: #edf1f5; }
    body { max-width: 1280px; margin: 0 auto; padding: 32px 20px 64px; }
    h1 { margin: 0 0 8px; font-size: clamp(1.8rem, 4vw, 3.2rem); letter-spacing: -.04em; }
    .muted, .note { color: #9ca8b5; } .note { max-width: 850px; line-height: 1.5; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 12px; margin: 28px 0; }
    .card { background: #1b222b; border: 1px solid #303b47; border-radius: 12px; padding: 16px; }
    .card strong { display: block; font-size: 1.8rem; margin-top: 6px; } .card span { color: #9ca8b5; font-size: .85rem; }
    .chart-wrap { background: #151b22; border: 1px solid #303b47; border-radius: 12px; padding: 16px; overflow-x: auto; }
    .chart-area { position: relative; } svg { display: block; min-width: 720px; width: 100%; height: 430px; } .grid { stroke: #303b47; stroke-width: 1; }
    .line { fill: none; stroke-width: 3; } .created { stroke: #6ee7b7; } .open { stroke: #60a5fa; }
    .comments { stroke: #fbbf24; } .new-comments { stroke: #f472b6; }
    .point { fill: #151b22; fill-opacity: .72; stroke: #9ca8b5; stroke-opacity: .62; stroke-width: 1.25; cursor: crosshair; } .point:hover { fill-opacity: .95; stroke: #edf1f5; stroke-opacity: 1; stroke-width: 2; } .axis-label { fill: #9ca8b5; font-size: 11px; } .axis-line { stroke: #52606d; }
    .points-hidden .point { fill: transparent; fill-opacity: 0; stroke: transparent; stroke-opacity: 0; }
    .points-hidden .point:hover { fill: #151b22; fill-opacity: .72; stroke: #edf1f5; stroke-opacity: 1; stroke-width: 2; }
    .tooltip { position: absolute; pointer-events: none; display: none; z-index: 2; min-width: 190px; padding: 10px 12px; border: 1px solid #52606d; border-radius: 8px; background: #0d1117; box-shadow: 0 8px 24px #0008; color: #edf1f5; font-size: .82rem; line-height: 1.5; }
    .tooltip strong { display: block; margin-bottom: 3px; } .tooltip-row { display: flex; justify-content: space-between; gap: 18px; }
    .controls { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; margin: 20px 0; } .control { display: grid; gap: 5px; color: #9ca8b5; font-size: .85rem; } input { color: #edf1f5; background: #1b222b; border: 1px solid #465463; border-radius: 6px; padding: 7px; }
    .legend { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0 0; } .legend-item { display: inline-flex; align-items: center; gap: 6px; padding: 7px 10px; border: 1px solid #303b47; border-radius: 7px; color: #c6d0da; font-size: .85rem; } label { cursor: pointer; }
    .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 5px; } .dot.created { background: #6ee7b7; } .dot.open { background: #60a5fa; } .dot.comments { background: #fbbf24; } .dot.new-comments { background: #f472b6; }
    table { width: 100%; border-collapse: collapse; margin-top: 24px; font-size: .9rem; } th, td { padding: 9px; border-bottom: 1px solid #303b47; text-align: right; } th:first-child, td:first-child { text-align: left; }
    details { margin-top: 24px; border: 1px solid #303b47; border-radius: 10px; padding: 0 14px 14px; }
    summary { cursor: pointer; padding: 14px 0; color: #c6d0da; font-weight: 600; }
    .table-wrap { overflow-x: auto; max-height: 70vh; }
    @media (max-width: 700px) { body { padding: 22px 12px 42px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div class="muted">${data.start} through ${data.end} · UTC day cutoffs · generated ${escapeHtml(data.generatedAt)}</div>
  <p class="note">This report reconstructs historical values from the current GitHub API data. Deleted comments and historical snapshots that GitHub no longer exposes cannot be recovered. Bot values are shown in brackets.</p>
  <div class="controls"><label class="control">From <input id="from-date" type="date" min="${data.start}" max="${data.end}" value="${data.start}"></label><label class="control">To <input id="to-date" type="date" min="${data.start}" max="${data.end}" value="${data.end}"></label></div>
  <section class="cards" id="cards"></section>
  <div class="chart-wrap"><div class="chart-area"><svg id="chart" role="img" aria-label="GitHub pull request and comment telemetry"></svg><div id="tooltip" class="tooltip"></div></div><div class="legend" id="legend"></div></div>
  <details class="daily-table"><summary>Show daily data table</summary><div class="table-wrap"><table><thead><tr><th>Date</th><th>Created PRs</th><th>Open PRs</th><th>Comments on open PRs</th><th>New comments</th></tr></thead><tbody id="table-body"></tbody></table></div></details>
  <script>
    const data = ${json};
    const series = [
      { key: "created", label: "Created PRs", className: "created", axis: "pr" },
      { key: "open", label: "Open PRs", className: "open", axis: "pr" },
      { key: "comments", label: "Comments on open PRs", className: "comments", axis: "comments" },
      { key: "newComments", label: "New comments", className: "new-comments", axis: "comments" }
    ];
    const visible = Object.fromEntries(series.map((item) => [item.key, true]));
    const chart = document.getElementById("chart");
    const tooltip = document.getElementById('tooltip');
    function maxFor(axis) { return Math.max(1, ...data.points.map((point) => Math.max(...series.filter((item) => item.axis === axis).map((item) => point[item.key])))); }
    function render() {
      const from = document.getElementById('from-date').value, to = document.getElementById('to-date').value;
      const points = data.points.filter((point) => point.date >= from && point.date <= to);
      if (!points.length) return;
      const width = Math.max(720, chart.clientWidth || 720), height = 430, left = 52, right = 52, top = 22, bottom = 42;
      const maxForRange = (axis) => Math.max(1, ...points.map((point) => Math.max(...series.filter((item) => item.axis === axis).map((item) => point[item.key]))));
      const innerWidth = width - left - right, innerHeight = height - top - bottom, prMax = maxForRange("pr"), commentsMax = maxForRange("comments");
      const x = (index) => left + (points.length === 1 ? innerWidth / 2 : index * innerWidth / (points.length - 1));
      const y = (value, axis) => top + innerHeight - value / (axis === "pr" ? prMax : commentsMax) * innerHeight;
      const path = (item) => points.map((point, index) => (index ? "L" : "M") + x(index) + " " + y(point[item.key], item.axis)).join(" ");
      const grids = [0, .25, .5, .75, 1].map((fraction) => '<line class="grid" x1="' + left + '" x2="' + (width - right) + '" y1="' + (top + fraction * innerHeight) + '" y2="' + (top + fraction * innerHeight) + '"/>').join('');
      const lines = series.filter((item) => visible[item.key]).map((item) => '<path class="line ' + item.className + '" d="' + path(item) + '"/>').join('');
      const tickStep = Math.max(1, Math.ceil(points.length / 10));
      const tickIndexes = points.map((_, index) => index).filter((index) => index === 0 || index === points.length - 1 || index % tickStep === 0);
      const labels = tickIndexes.map((index) => '<line class="axis-line" x1="' + x(index) + '" x2="' + x(index) + '" y1="' + (top + innerHeight) + '" y2="' + (top + innerHeight + 6) + '"/><text class="axis-label" x="' + x(index) + '" y="' + (height - 12) + '" text-anchor="middle">' + points[index].date + '</text>').join('');
      const rangeStart = Date.parse(from + 'T00:00:00Z'), rangeEnd = Date.parse(to + 'T00:00:00Z');
      const markerCutoff = new Date(rangeStart); markerCutoff.setUTCMonth(markerCutoff.getUTCMonth() + 2);
      const showMarkers = rangeEnd <= markerCutoff.getTime();
      const markers = series.filter((item) => visible[item.key]).map((item) => points.map((point, index) => '<circle class="point ' + item.className + '" data-index="' + index + '" data-key="' + item.key + '" cx="' + x(index) + '" cy="' + y(point[item.key], item.axis) + '" r="4"/>').join('')).join('');
      chart.setAttribute('viewBox', '0 0 ' + width + ' ' + height); chart.setAttribute('class', showMarkers ? '' : 'points-hidden'); chart.innerHTML = grids + '<line class="axis-line" x1="' + left + '" x2="' + (width - right) + '" y1="' + (top + innerHeight) + '" y2="' + (top + innerHeight) + '"/>' + lines + markers + labels + '<text x="8" y="' + (top + 5) + '" fill="#60a5fa" font-size="11">PRs 0-' + prMax + '</text><text x="' + (width - 8) + '" y="' + (top + 5) + '" fill="#fbbf24" text-anchor="end" font-size="11">Comments 0-' + commentsMax + '</text>';
      chart.querySelectorAll('.point').forEach((point) => point.addEventListener('mouseenter', (event) => {
        const target = event.currentTarget, pointData = points[Number(target.dataset.index)];
        tooltip.innerHTML = '<strong>' + pointData.date + '</strong>' + series.map((item) => '<div class="tooltip-row"><span>' + item.label + '</span><span>' + pointData[item.key] + '</span></div>').join('');
        tooltip.style.display = 'block'; tooltip.style.left = Math.min(Number(target.getAttribute('cx')) + 12, width - 215) + 'px'; tooltip.style.top = Math.max(Number(target.getAttribute('cy')) - 30, 4) + 'px';
      }));
      chart.querySelectorAll('.point').forEach((point) => point.addEventListener('mouseleave', () => { tooltip.style.display = 'none'; }));
      const latest = points[points.length - 1], totalCreated = points.reduce((sum, point) => sum + point.created, 0), peakOpen = Math.max(...points.map((point) => point.open));
      document.getElementById('cards').innerHTML = [['Created PRs', totalCreated], ['Peak open PRs', peakOpen], ['Latest open PRs', latest.open], ['Latest comments', latest.comments]].map(([label, value]) => '<div class="card"><span>' + label + '</span><strong>' + value + '</strong></div>').join('');
      const tableDetails = document.querySelector('.daily-table');
      tableDetails.querySelector('summary').textContent = 'Show daily data table (' + points.length + ' days in selected range)';
      if (tableDetails.open) {
        document.getElementById('table-body').innerHTML = points.map((point) => '<tr><td>' + point.date + '</td><td>' + point.created + ' (' + point.createdByBots + ' bot)</td><td>' + point.open + '</td><td>' + point.comments + ' (' + point.botComments + ' bot)</td><td>' + point.newComments + ' (' + point.newBotComments + ' bot)</td></tr>').join('');
      }
    }
    document.getElementById('legend').innerHTML = series.map((item) => '<label class="legend-item"><input type="checkbox" data-key="' + item.key + '" checked><span class="dot ' + item.className + '"></span>' + item.label + ' (' + (item.axis === 'pr' ? 'PR count' : 'comment count') + ')</label>').join('');
    document.querySelectorAll("input[data-key]").forEach((input) => input.addEventListener("change", (event) => { const target = event.currentTarget; if (!(target instanceof HTMLInputElement)) return; visible[target.dataset.key] = target.checked; render(); }));
    document.querySelector('.daily-table').addEventListener('toggle', (event) => { if (event.currentTarget.open) render(); });
    document.getElementById('from-date').addEventListener('change', render); document.getElementById('to-date').addEventListener('change', render);
    render(); window.addEventListener("resize", render);
  </script>
</body>
</html>`
}
