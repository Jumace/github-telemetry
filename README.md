# Repository Telemetry

Repository Telemetry collects repository history into a local dataset, then runs repeatable analyses against that data. Results are JSON; supported results can be rendered as standalone HTML.

## Start here

- [Get Started](docs/GET_STARTED.md) — install, collect, analyze, and render.
- [Project Background](docs/PROJECT_BACKGROUND.md) — the idea and goals.
- [Architecture](docs/ARCHITECTURE.md) — data flow, modules, and design decisions.
- [Glossary](docs/GLOSSARY.md) — project terms and metric definitions.
- [Testing](docs/TESTING.md) — run and extend tests.
- [Contributing](docs/CONTRIBUTE.md) — development workflow.
- [Deployment](docs/DEPLOYMENT.md) — packaging and runtime requirements.
- [Code of Conduct](docs/CODE_OF_CONDUCT.md).

Node.js 22.5 or newer and pnpm 12.23.0 are required. The pnpm version is pinned in `package.json`; Node.js provides the built-in `node:sqlite` module.

Generated analysis JSON and HTML reports belong in `reports/`; Git ignores that directory. Local collection data belongs in `.github-telemetry/`, which is also ignored.

## Quick workflow

```sh
pnpm run repo-telemetry -- collect git \
  --repo /path/to/checkout \
  --dataset .github-telemetry/dataset.sqlite
pnpm run repo-telemetry -- analyze code-lifecycle \
  --dataset .github-telemetry/dataset.sqlite \
  --output reports/code-lifecycle.json
pnpm run repo-telemetry -- render code-lifecycle \
  --input reports/code-lifecycle.json \
  --output reports/code-lifecycle.html
```

See [Get Started](docs/GET_STARTED.md) for GitHub collection and PR activity commands.

## Compatibility command

The original one-command GitHub report remains available:

```sh
pnpm run github-telemetry -- --repo owner/repo --start 2026-01-01 --end 2026-08-21
```

For the reusable local dataset workflow, use the `repo-telemetry` commands in [Get Started](docs/GET_STARTED.md).
