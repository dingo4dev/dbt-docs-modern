# Contributing to dbtv

For installation and normal use, start with the [user guide](docs/usage.md). To work on dbtv, clone the [repository](https://github.com/dingo4dev/dbtv) and run the commands below from its root.

## Run the sample project

Use Node.js 24 and npm. Install the locked dependencies and start Vite with the Jaffle Shop fixtures in `data/`.

```sh
npm ci
npm run dev
```

Try the [order ID trace](docs/lineage.md#trace-an-order-id) to check a graph change. When reporting a problem, include the steps, expected result and actual result. Use the sample or a minimal sanitized fixture. Real manifests and saved snapshots can expose SQL and project metadata.

## Edit the documentation

| File | Audience and purpose |
| --- | --- |
| [PYPI.md](PYPI.md) | Package visitors. Keep the introduction, three highlights, quick start and an absolute link to the user guide. |
| [README.md](README.md) | GitHub visitors. Explain what dbtv does, how to try it and where to learn more. |
| [docs/usage.md](docs/usage.md) | Users installing, previewing, publishing or troubleshooting docs. |
| [docs/lineage.md](docs/lineage.md) | Users exploring the graph, selectors and column evidence. |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Contributors building, testing or packaging dbtv. |

The `readme` field in [pyproject.toml](pyproject.toml) supplies the PyPI description. Changes to that file’s content reach PyPI with the next release. Include new documentation files in the source distribution if the packaged guides link to them.

## Build the viewer

```sh
npm run build
npm run preview
```

The build produces one reusable `dist/index.html` under 1 MiB before project data. It removes unused Astryx class rules, compresses the inline JavaScript with gzip and bundles the worker, fonts and notices. Use a browser with `DecompressionStream` support. The older `--viewer` flag produces the same viewer. **Save HTML** works in production builds.

To embed a project for offline testing, choose a separate output path. Keep private data out of the tracked viewer.

```sh
npm run build -- --artifacts data --out build/sample.html
npm run build -- --artifacts "../my-dbt-project/target" --out build/my-project.html
```

### Interface and theme

Vue 3 and [Vue Flow](https://vueflow.dev/) handle the catalog and graph. [Dagre](https://github.com/dagrejs/dagre) runs in an inline worker. React 19 renders the Astryx theme, resize handle and selector controls. CSS Modules and [Open Props](https://open-props.style/) connect the Vue interface to Astryx theme tokens. See the [rebuild notes](https://github.com/dingo4dev/dbtv/blob/main/REBUILD_PLAN.md) for design choices and regression checks.

Development and production share [src/main.tsx](https://github.com/dingo4dev/dbtv/blob/main/src/main.tsx). The [dbt Neutral theme](https://github.com/dingo4dev/dbtv/blob/main/src/themes/dbt-neutral/dbtNeutralTheme.ts) extends Astryx Neutral with orange accents for actions, selected resources and lineage paths. Check light and dark surfaces. After editing the theme or upgrading Astryx, run `npm run theme:build` and commit the generated theme files alongside the source.

## Test changes

```sh
npm test
npm run build
npm run test:browser
npx astryx doctor --built dist
```

The browser suite uses Playwright Core with a local Chrome or Chromium installation. Set `CHROME_PATH` to its executable if needed. The suite checks hosted navigation and artifact refresh, offline imports and exports, desktop and touch interaction, and a synthetic 1,000-resource graph.

## Package and verify a release

Use Python 3.10 or newer and uv alongside the frontend tools. Keep the base version in `pyproject.toml`, `package.json` and the root entries of `package-lock.json` in sync.

For a documentation-only post-release, append `.postN` to the Python version in `pyproject.toml` only. For example, `1.0.1.post1` ships the `1.0.1` viewer. Use the full Python version for the GitHub tag and publication. Before uploading, compare the HTML and CLI files with the original release to confirm they are identical.

```sh
npm test
npm run release:build
npm run test:browser
npx astryx doctor --built dist
```

`release:build` rebuilds the viewer, creates a source archive, builds a wheel from that archive, verifies the viewer and MIT license, and runs Python tests against the installed wheel in isolation. It writes `index.html`, the wheel, the source archive and `SHA256SUMS` to `build/release/`. Publishing is a separate step.

To try a local wheel, run `uv tool install ./build/release/dbtv-1.0.1-py3-none-any.whl` with the version you built. Check that the package description matches `PYPI.md`. For a public release, follow the [maintainer instructions](https://github.com/dingo4dev/dbtv/blob/main/INSTALLATION_PLAN.md#publish-a-verified-github-release-to-pypi) to attach all four files to the matching GitHub tag, publish to PyPI and verify the downloads.
