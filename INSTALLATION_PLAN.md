# Install dbtv

Give dbt users two ways to open their catalog and trace column lineage. Download a ready-to-use `index.html` from GitHub Releases, or install the dbtv command once with uv. Both use the same viewer and keep the frontend build out of the user's workflow.

## Try the local release

Run `uv tool install .` from this checkout, or install the tested wheel from `build/release/`. The [user guide](docs/usage.md) covers installation from PyPI or GitHub Releases, generation and local preview.

## Quick start for PyPI releases

Run these commands in a project with dbt on the command path.

```sh
uv tool install dbtv
dbtv docs generate
dbtv docs serve
```

For a job that already runs `dbt docs generate`, add just **`dbtv apply`** after successful generation. It replaces `target/index.html`, including customized HTML, without a prompt or backup. Use `dbtv apply --output-dir site` to export a separate copy instead.

## Name and distribution

[uv installs each tool in its own environment](https://docs.astral.sh/uv/concepts/tools/). Keep dbt, its adapter and project settings in the user's existing environment. Package the viewer with dbtv so applying and previewing it do not require Node.js or another download.

**Use lowercase dbtv everywhere.** The [opening screen](src/App.vue), [header](src/Workspace.vue), [browser tab titles](src/lib/workspace.js), [logo’s accessible title](src/assets/lineage.svg) and documentation share the same name. The logo artwork stays the same. The sample catalog tab reads **Catalog · jaffle_shop · dbtv**.

The GitHub repository is [dingo4dev/dbtv](https://github.com/dingo4dev/dbtv). Keep the `index.html` filename and browser storage keys stable to preserve deployment paths and saved preferences.

**Use the [MIT license](https://spdx.org/licenses/MIT.html) for dbtv.** Add a root `LICENSE` file, retain the [README declaration](README.md#license), replace ISC in the root [package.json](package.json) and [lockfile](package-lock.json) entries, and use MIT in the [Python package metadata](https://packaging.python.org/en/latest/guides/writing-pyproject-toml/#license-and-license-files). Keep third-party licenses and notices intact.

## In scope

- **GitHub Releases.** Offer the [ready-to-use viewer](dist/index.html) as a download. Show how to replace dbt’s `index.html` manually or with a single command after docs generation.
- **Python CLI.** Install dbtv once with uv. Support both the familiar `dbtv docs generate` and `dbtv docs serve` commands and the shorter `dbtv generate` and `dbtv serve` aliases. Each pair shares its flags, defaults, output and exit codes.
- **Replace the viewer in place.** By default, `dbtv apply` replaces `target/index.html` and leaves the dbt JSON files unchanged. A publishing job keeps using its current paths.
- **Always replace existing HTML.** Once the project files pass validation, replace the destination `index.html` even if it is customized or unrecognized. Do not prompt, require `--force`, or create a backup. Create the file if it is missing. Both generate commands use the same policy after dbt succeeds.
- **Separate output.** Use `dbtv apply --output-dir site` to write the viewer and project JSON to a separate folder and leave the source folder untouched.
- **Getting started.** Show how to use either option with dbt’s existing project files. Users should be able to skip the frontend build.

## Generate and preview docs

| Full command | Short alias | Behavior |
| --- | --- | --- |
| `dbtv docs generate --target prod` | `dbtv generate --target prod` | Run the project's `dbt docs generate --target prod`, then apply the viewer after success. |
| `dbtv docs serve --port 8080` | `dbtv serve --port 8080` | Preview the bundled viewer and existing project JSON on localhost. Leave files on disk unchanged. |

**Generation** uses the caller's dbt executable, working directory and environment. Forward dbt arguments, including project and profile paths, variables and target options. Preserve dbt's output and failure status. If dbt fails, skip the viewer replacement. A project that manages dbt and its adapter through uv can use [`uv run` with an external command](https://docs.astral.sh/uv/concepts/projects/run/), for example `uv run dbtv generate`.

**Existing jobs** can keep their current commands. For example, `uv run dbt docs generate && dbtv apply` adds the replacement only after successful generation. Continue publishing `target/index.html`, `target/manifest.json` and optional `target/catalog.json`. Repeat the apply step whenever dbt regenerates its viewer.

**Preserving a custom page.** If the project JSON already exists, use `dbtv apply --output-dir site` to write a separate copy. The normal generation command may itself overwrite `target/index.html` before dbtv runs. Keep any custom source page outside dbt's generated directory.

**Local preview** works without a prior `dbtv apply`. Both serve commands use dbtv's own local server so dbt cannot replace the page on startup.

## How it works today

The [viewer](src/lib/portable.js) reads `manifest.json` and optional `catalog.json` beside the HTML. When dbt writes a new `index.html`, users have to copy the viewer again.

- **dbt Core 1.x.** In 1.12.8, both [generation](https://github.com/dbt-labs/dbt/blob/v1.12.8/core/dbt/task/docs/generate.py#L230-L232) and [local preview](https://github.com/dbt-labs/dbt/blob/v1.12.8/core/dbt/task/docs/serve.py#L13-L16) copy dbt’s own viewer into the target folder.
- **dbt v2.** The [native site uses Parquet](https://docs.getdbt.com/reference/commands/cmd-docs). In 2.0.15, [generation runs a compile](https://github.com/dbt-labs/dbt/blob/v2.0.15/crates/dbt-main/src/dbt_lib.rs#L2492-L2521) with [JSON enabled by default](https://github.com/dbt-labs/dbt/blob/v2.0.15/crates/dbt-clap-core/src/lib.rs#L2006-L2014). The manifest stays in the target folder even when dbt exports the site elsewhere. Skipping compilation or disabling JSON can leave an old manifest.
- **Catalog freshness.** The [indexed compile in 2.0.15](https://github.com/dbt-labs/dbt/blob/v2.0.15/crates/dbt-main/src/dbt_lib.rs#L2021-L2034) can leave an older `catalog.json` in place. In a local DuckDB project, dbt 2.0.12 wrote a two-model catalog with `--write-json --write-catalog`. A second run with default flags refreshed the manifest and kept that catalog. The CLI and viewer warn when run IDs differ or dbt reports errors collecting metadata.

## Behavior when project files are missing

Follow the [viewer’s loading rules](src/lib/portable.js) and [manifest checks](src/lib/artifacts.js) before writing files.

- If `manifest.json` is absent, look for a compatible `metadata.json`. If the selected manifest is missing or invalid, stop before replacing HTML and explain how to generate the required JSON.
- A missing `catalog.json` still allows users to explore documented resources and lineage. Warn if the catalog is unreadable and continue with the manifest.
- Keep generation explicit. When preview has no manifest, display a suggestion to run `dbtv docs generate` and stop. Preview itself should never query the warehouse.

## Release and verification plan

Build the viewer once per version. Include that exact file in the Python wheel, source distribution and [GitHub release](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases). Provide a direct HTML download and tested shell and PowerShell examples for the latest release and a pinned version. Download to a temporary file first so a failed transfer leaves the user's page intact.

| Check | Evidence for release |
| --- | --- |
| Viewer | The reusable HTML stays below 1 MiB, carries the new name and existing logo, and passes the project’s browser suite and Astryx checks. |
| Package | Install the locally built wheel with uv in a clean environment. Verify `dbtv --help`, version, MIT metadata and byte-for-byte HTML parity. Confirm that applying and serving existing JSON work offline without dbt or Node.js. |
| Replacement | Run `apply` twice, including over customized HTML. Verify that no backup appears, the source JSON is unchanged, invalid manifests prevent writes, and separate output leaves the source folder alone. |
| Generation | Compare both aliases with native dbt on a sample project. Check profile and target flags, custom directories, fresh and reused artifacts, and a failing dbt process. Verify that dbtv skips its replacement after a failure. |
| Preview | Open both serve aliases on a custom port, confirm Catalog and Lineage load, and check that preview changes no files. Verify behavior without a manifest and without a catalog. |
| Public installation | After release, test `uv tool install dbtv` in a clean environment and compare the downloaded GitHub asset with the installed viewer. |

## Local verification for 1.0.0

- `npm run release:build` built the wheel, source distribution, HTML and checksums in `build/release/`. The reusable viewer is 910,750 bytes. The HTML in the two packages, standalone download and installed CLI output matched byte for byte.
- Installed the wheel directly and by name with uv using an isolated local package directory. Ran 13 CLI tests, 21 JavaScript tests and the browser suite. Astryx reported 26 passes, no failures and one warning about the Windows npm launcher. The launcher points to the project's Astryx CLI.
- Tested dbt Core 1.12.8 and dbt 2.0.12 locally on Windows with DuckDB. Checked a failed profile, a separate export, missing and reused catalogs, and both preview commands. Traced `sales.order_id` to `orders.id` in Chromium. Checked both download examples against a local HTTP fixture.

For each release, check the public GitHub and PyPI downloads against the same `SHA256SUMS` file and test both installation paths in clean environments.

## Publish a verified GitHub release to PyPI

The [manual publishing workflow](.github/workflows/publish.yml) runs on `main` in `dingo4dev/dbtv`. The GitHub environment `pypi` is restricted to that branch. Only the final upload step receives the [PyPI API token](https://docs.pypi.org/publishing/publishing-to-pypi/#using-an-api-token) stored in the `PYPI_API_TOKEN` environment secret.

For the first release, use the Nexquro PyPI account. Once the project exists, replace the initial account-wide token with one scoped to `dbtv` and revoke the original token on PyPI. Keep the token out of source files, release notes and workflow inputs.

1. Build and test the release, then publish the four verified files to the matching GitHub tag.
2. Compute the local checksum file's digest with `sha256sum build/release/SHA256SUMS` or `(Get-FileHash build/release/SHA256SUMS).Hash` in PowerShell.
3. From GitHub Actions, run **Publish dbtv to PyPI** on `main`. Enter the version without the leading `v` and the 64-character digest. The workflow checks all four downloads and sends only the wheel and source archive to PyPI. It runs only when invoked manually.
4. Check the new version on PyPI, compare each package digest with the local release and test `uv tool install dbtv` in a clean environment.

## Live demo updates

Publishing a stable GitHub release such as `v1.2.0` or `v1.2.0.post1` runs [Update the live demo](.github/workflows/demo.yml). The workflow records the tag and exact commit in [nexquro/dbtv-demo](https://github.com/nexquro/dbtv-demo/blob/main/dbtv-release.json). Drafts, prereleases, repeated events and older versions leave the pin unchanged. PyPI publication is independent.

The `demo-release` environment accepts only `v*` tags. Its `DEMO_DEPLOY_KEY` secret is the SSH key for writing to the demo repository. The [Pages workflow](https://github.com/nexquro/dbtv-demo/actions/workflows/pages.yml) verifies the release, tests the viewer and deploys the [Jaffle Shop demo](https://nexquro.github.io/dbtv-demo/). If the pin fails to update, rerun the [release job](https://github.com/dingo4dev/dbtv/actions/workflows/demo.yml). If the pin is correct but deployment failed, rerun Pages in the demo repository.
