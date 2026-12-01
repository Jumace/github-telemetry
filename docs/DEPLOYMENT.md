# Deployment

Repository Telemetry is currently a local CLI tool; it has no hosted service or server deployment.

## Runtime requirements

- Node.js 22.5 or newer for `node:sqlite`.
- Git on `PATH` for local Git collection.
- `gh` on `PATH` and authenticated for GitHub collection.

## Build and run

```sh
npm ci
npm run build
```

The package currently exposes development commands through npm scripts:

```sh
npm run repo-telemetry -- --help
npm run github-telemetry -- --help
```

For a local checkout, run commands with a dataset path outside generated build output. Back up the SQLite dataset if it contains collection state you need to preserve.

By convention, keep the dataset in `.github-telemetry/` and generated JSON/HTML in `reports/`. Both folders are ignored by Git so local data and generated reports do not become source changes.

## Data and credentials

The SQLite dataset may contain repository history, author metadata, pull request details, and discussion comments. Store it according to the repository's privacy requirements. Authentication is delegated to GitHub CLI; do not place tokens in command arguments or commit them to the repository.

## Release/deployment status

There is no automated release or hosted deployment process currently defined. The current repository is private and versioned as an application/tool under active development.
