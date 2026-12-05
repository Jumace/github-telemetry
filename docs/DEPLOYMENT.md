# Deployment

RepoCrumbs is a local CLI tool; its data collection and analysis run on the user's machine. The project also publishes its documentation as a static GitHub Pages site.

## Runtime requirements

- Node.js 22.5 or newer for `node:sqlite`.
- pnpm 12.23.0, pinned in `package.json`.
- Git on `PATH` for local Git collection.
- `gh` on `PATH` and authenticated for GitHub collection.

## Build and run

```sh
pnpm install --frozen-lockfile
pnpm build
```

The package currently exposes development commands through pnpm scripts:

```sh
pnpm run repocrumbs collect --help
pnpm run repocrumbs --help
```

For a local checkout, run commands with a dataset path outside generated build output. Back up the SQLite dataset if it contains collection state you need to preserve.

By convention, keep the dataset in `.repocrumbs/` and generated JSON/HTML in `reports/`. Both folders are ignored by Git so local data and generated reports do not become source changes.

`pnpm-workspace.yaml` allows the `esbuild` install script because the CLI toolchain depends on its platform binary. Other dependency build scripts are not broadly enabled.

## Data and credentials

The SQLite dataset may contain repository history, author metadata, pull request details, and discussion comments. Store it according to the repository's privacy requirements. Authentication is delegated to GitHub CLI; do not place tokens in command arguments or commit them to the repository.

## Documentation site

The standalone Starlight site is in `docs-site/`. Its Markdown pages are generated from the canonical files in `docs/` before development and production builds.

```sh
cd docs-site
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

The GitHub Actions workflow in `.github/workflows/docs.yml` builds the site on pushes to `main` that change documentation or site configuration, and deploys it to GitHub Pages. The expected project-site URL is [jumace.github.io/repocrumbs](https://jumace.github.io/repocrumbs/).

In the repository settings, configure Pages to use **GitHub Actions** as its build and deployment source. No custom domain is required.

## CLI release status

The CLI does not have an automated release or hosted application deployment process. It remains under active development.
