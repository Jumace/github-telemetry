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

## Collect local Git history

```sh
pnpm run repo-telemetry -- collect git \
  --repo /path/to/checkout \
  --dataset .github-telemetry/dataset.sqlite
```

This stores commits, file changes, diff hunks, and file snapshots in SQLite. Collection skips commits already stored in the dataset. Ensure the checkout has the branches and history you intend to analyze; shallow clones and missing refs result in incomplete collection.

## Collect pull requests and discussions

Authenticate once with GitHub CLI:

```sh
gh auth login
pnpm run repo-telemetry -- collect github \
  --repo owner/repo \
  --dataset .github-telemetry/dataset.sqlite
```

Pass `--refresh` to replace previously collected GitHub data:

```sh
pnpm run repo-telemetry -- collect github \
  --repo owner/repo \
  --dataset .github-telemetry/dataset.sqlite \
  --refresh
```

## Run analyses

Analysis results are JSON. By default, JSON is written to stdout; `--output` saves it to a file.

```sh
pnpm run repo-telemetry -- analyze code-lifecycle \
  --dataset .github-telemetry/dataset.sqlite \
  --output reports/code-lifecycle.json

pnpm run repo-telemetry -- analyze pr-activity \
  --dataset .github-telemetry/dataset.sqlite \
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
pnpm run repo-telemetry -- render pr-activity \
  --input reports/pr-activity.json \
  --output reports/pr-activity.html

pnpm run repo-telemetry -- render code-lifecycle \
  --input reports/code-lifecycle.json \
  --output reports/code-lifecycle.html
```

Open the generated self-contained HTML file in a browser. PR activity includes an interactive chart, date range controls, series toggles, summary values, and a daily table. Code lifecycle includes summary cards, change/survival bars, revision-frequency tables, and expandable cohort/directory breakdowns.

Generated analysis JSON and HTML examples use `reports/`, which is ignored by Git. The default dataset location, `.github-telemetry/`, is also ignored because it contains local collection data.

## Existing one-command report

The original command remains for compatibility. It fetches/caches GitHub data and directly writes HTML:

```sh
pnpm run github-telemetry -- \
  --repo owner/repo \
  --start 2026-01-01 \
  --end 2026-08-21
```

The unified local workflow is preferred when you want a reusable dataset, JSON analysis output, or a separate render step.
