# Get Started

## Requirements

- Node.js 22.5 or newer (`node:sqlite` is used for the local dataset).
- pnpm 12.23.0 (the project pins this version in `package.json`).
- Git installed and available on `PATH` for local collection.
- GitHub CLI (`gh`) authenticated with `gh auth login` for GitHub collection.

## Install

Install pnpm using the [official instructions](https://pnpm.io/installation), selecting version 12.23.0, then install the locked dependencies:

```sh
pnpm install --frozen-lockfile
```

## Run a saved report plan

Create `.repocrumbs.jsonc` in the repository. The plan uses user-facing insights; RepoCrumbs collects the required source data and writes one JSON bundle. HTML is optional:

```jsonc
{
  "repositories": ["owner/repo"],
  "dataset": ".repocrumbs/dataset.sqlite",
  "report": {
    "insights": [
      { "type": "code-lifecycle" },
      { "type": "pr-activity", "start": "2026-01-01", "end": "2026-08-21" }
    ],
    "outputs": {
      "json": "reports/summary.json",
      "html": "reports/summary.html"
    }
  }
}
```

Run it from the repository checkout:

```sh
pnpm run repocrumbs run
```

Config is discovered only in the current directory; pass `--config path/to/file.jsonc` to select another file. Config paths are relative to the config file. CLI options override the config, for example `--repo owner/other-repo`, `--dataset path/to/data.sqlite`, `--start YYYY-MM-DD`, `--end YYYY-MM-DD`, `--json-output path.json`, and `--html-output path.html`. Repeated `--repo` values replace the configured repository list. `run` supports checkout-free GitHub PR collection and Git-history collection across repositories and reports per-repository failures. For a `code-lifecycle` insight, `branches` may be `"default"`, `"all"`, or a list of branch names; omitted `branches` uses remote-advertised `HEAD`. An optional positive `limit` caps ancestry per selected branch; omitted means full history. When no matching local checkout is available, Git objects are fetched into a rebuildable cache beside the SQLite dataset. Git uses configured credential helpers or the SSH agent; do not put credentials in config. Lower-level `collect`, `analyze`, and `render` commands remain available.

## Collect local Git history

```sh
pnpm run repocrumbs collect git \
  --repo /path/to/checkout \
  --dataset .repocrumbs/dataset.sqlite
```

This stores commits, file changes, diff hunks, and file snapshots in SQLite. Collection skips commits already stored in the dataset. Ensure the checkout has the branches and history you intend to analyze; shallow clones and missing refs result in incomplete collection.

## Collect pull requests and discussions

Authenticate once with GitHub CLI:

```sh
gh auth login
pnpm run repocrumbs collect github \
  --repo owner/repo \
  --dataset .repocrumbs/dataset.sqlite
```

Pass `--refresh` to replace previously collected GitHub data:

```sh
pnpm run repocrumbs collect github \
  --repo owner/repo \
  --dataset .repocrumbs/dataset.sqlite \
  --refresh
```

## Run analyses

Analysis results are JSON. By default, JSON is written to stdout; `--output` saves it to a file.

```sh
pnpm run repocrumbs analyze code-lifecycle \
  --dataset .repocrumbs/dataset.sqlite \
  --output reports/code-lifecycle.json

pnpm run repocrumbs analyze pr-activity \
  --dataset .repocrumbs/dataset.sqlite \
  --repo owner/repo \
  --start 2026-01-01 \
  --end 2026-08-21 \
  --output reports/pr-activity.json
```

`pr-activity` requires a repository and inclusive UTC date range. It reads previously collected GitHub data from the dataset and does not fetch GitHub itself.

`code-lifecycle` summarizes lines and TypeScript/JavaScript functions separately. It reports change latency percentiles, changed-within rates, survival, revision-count buckets, and breakdowns by introduction month and directory. The denominators for fixed-day windows include only entities old enough to have reached that observation window.

## Render analysis JSON as HTML

Rendering is a separate step and reads the analysis JSON file:

```sh
pnpm run repocrumbs render pr-activity \
  --input reports/pr-activity.json \
  --output reports/pr-activity.html

pnpm run repocrumbs render code-lifecycle \
  --input reports/code-lifecycle.json \
  --output reports/code-lifecycle.html
```

Open the generated self-contained HTML file in a browser. PR activity includes an interactive chart, date range controls, series toggles, summary values, and a daily table. Code lifecycle includes summary cards, change/survival bars, revision-frequency tables, and expandable cohort/directory breakdowns.

Generated analysis JSON and HTML examples use `reports/`, which is ignored by Git. The default dataset location, `.repocrumbs/`, is also ignored because it contains local collection data.

## Generate a PR activity report directly

This command fetches/caches GitHub data and directly writes HTML:

```sh
pnpm run repocrumbs report github-pr-activity \
  --repo owner/repo \
  --start 2026-01-01 \
  --end 2026-08-21
```

Use the collect/analyze/render workflow when you want a reusable dataset, JSON analysis output, or a separate render step.
