# Testing

## Run checks

```sh
pnpm test
pnpm build
pnpm lint
```

`pnpm lint` runs Oxlint using the checked-in `.oxlintrc.json` configuration.

## Test approach

Tests should verify observable behavior through module interfaces:

- Analysis tests use `MemoryDataset` and assert returned records/metrics.
- Dataset tests use temporary SQLite files and verify values survive reopening.
- Git collector tests create temporary Git repositories with known commit histories.
- Report tests verify rendered HTML output from known report data.
- Existing GitHub tests cover normalization and query constraints without requiring live credentials.

Avoid tests that depend on private helpers or live GitHub access. Use small, explicit fixtures so timestamps, diffs, and expected metrics can be independently checked.

## Adding a feature

For a new analysis, add a behavior test against the dataset interface first, implement the smallest vertical slice, expose it through the CLI, then run all three checks. For collection or persistence changes, include a fixture that proves the collected facts can be analyzed after reopening the dataset.

## Manual smoke checks

For local Git collection, use a temporary or disposable repository:

```sh
pnpm run repo-telemetry -- collect git --repo /path/to/checkout --dataset /tmp/repo.sqlite
pnpm run repo-telemetry -- analyze code-lifecycle \
  --dataset /tmp/repo.sqlite \
  --output reports/code-lifecycle.json
pnpm run repo-telemetry -- render code-lifecycle \
  --input reports/code-lifecycle.json \
  --output reports/code-lifecycle.html
```

GitHub collection requires `gh auth login` and a repository accessible to the authenticated account. Automated tests should not require that setup.
