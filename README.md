# GitHub Telemetry

Generate a standalone HTML report showing daily pull request and discussion activity for a GitHub repository.

## Usage

Install dependencies and run the CLI from any directory:

```sh
npm install
npm run github-telemetry -- --repo owner/repo --start 2026-01-01 --end 2026-08-21
```

Use `--output path/to/report.html` to choose the output location. The command uses the authenticated `gh` CLI, so run `gh auth login` first. The repository must be supplied in `OWNER/REPO` format and does not need to be the current checkout.

Raw GitHub data is cached under `.github-telemetry/cache/` and reused on later runs. Cached data is never refreshed automatically. Use `--refresh` to manually replace it, or `--cache path` to choose a different cache file. The command prints whether cached or freshly fetched data is being used.

GraphQL retrieval keeps PR metadata and comments in separate bounded queries to stay below GitHub's query-node limit. It currently retrieves up to 100 issue comments and 50 review threads with up to 50 comments each per pull request. If a PR exceeds those limits, the run fails rather than silently producing incomplete data.

If GitHub returns an abuse-detection or HTTP 429 response, progress is saved under `.github-telemetry/`. Re-run the same command to resume. Use `--checkpoint path` to override the checkpoint location or `--no-resume` to ignore cached and checkpoint progress. Other API failures do not create or update checkpoint state.

The report includes daily PRs created, bot-created PRs, PRs open at the UTC day cutoff, accumulated comments on those open PRs, and new comments created while PRs were open. The chart series can be toggled independently.

Values are reconstructed from current GitHub API timestamps rather than historical snapshots. Deleted comments and unavailable historical state cannot be recovered.

The generated report includes labeled series for PR counts and comment counts. Use the `From` and `To` date controls to narrow the chart, summary cards, and table to any inclusive range available in the report.

## Development

```sh
npm test
npm run build
```
