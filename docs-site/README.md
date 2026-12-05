# Documentation site

This is a standalone Astro Starlight site for GitHub Pages. Its canonical prose lives in the repository's `docs/` directory; `scripts/sync-docs.mjs` mirrors those Markdown pages into the Starlight content collection before local development or production builds.

The site is independent of the RepoCrumbs CLI at runtime. Astro and Starlight are kept in this package, separate from the application dependencies.

## Preview locally

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Run these commands from `docs-site/`. Astro serves a local preview; the production build is written to the ignored `dist/` directory.

## Build

```sh
pnpm install --frozen-lockfile
pnpm build
```

The GitHub Actions workflow at `.github/workflows/docs.yml` builds and deploys `dist/` to GitHub Pages when documentation changes are pushed to `main`. Set the repository's Pages source to **GitHub Actions**. The project-site URL is `https://jumace.github.io/repocrumbs/`.
