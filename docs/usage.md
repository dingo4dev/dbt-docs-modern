# Using dbtv

Choose a starting point based on the files you have.

| I want to… | Start here |
| --- | --- |
| Generate docs for a dbt project | [Install and generate](#install-and-generate) |
| Explore an existing manifest without writing files | [Preview locally](#preview-locally) |
| Update a site after `dbt docs generate` | [Publish an existing build](#publish-an-existing-build) |
| Use dbtv without installing the CLI | [Download the HTML](#download-the-html) |
| Share a self-contained copy | [Use the viewer offline](#use-the-viewer-offline) |
| Follow a model or column through the project | [Lineage guide](lineage.md) |

## Install and generate

Install [dbtv from PyPI](https://pypi.org/project/dbtv/) with [uv](https://docs.astral.sh/uv/getting-started/installation/). The tool requires Python 3.10 or newer and includes the viewer. You don’t need Node.js. Only the generation command needs dbt and your adapter.

```sh
uv tool install dbtv
```

Open your dbt project in the shell where you normally run dbt. **Generation replaces `target/index.html` without a prompt or backup**, including any custom HTML. Save a copy of customizations first.

```sh
dbtv docs generate
dbtv docs serve
```

The first command runs your installed `dbt docs generate`. If dbt fails, dbtv returns the error code and skips the viewer replacement. The second command opens the catalog at [localhost:8080](http://localhost:8080/). Press **Ctrl+C** to stop the server.

| Command | Example | What it does |
| --- | --- | --- |
| `dbtv docs generate` | `dbtv generate --target prod --profiles-dir ./profiles` | Passes flags to dbt and installs the viewer after success. |
| `dbtv docs serve` | `dbtv serve --port 8090 --no-open` | Starts a preview on a different port without opening a browser. |
| `dbtv apply` | `dbtv apply --target-path build/target --output-dir site` | Exports existing artifacts and the viewer to a separate folder. |

`dbtv generate` and `dbtv serve` are short forms of the corresponding `docs` commands. If dbt is installed inside a uv project, use `uv run dbtv generate` from that project.

### Choose the artifact directory

By default, dbtv looks for `target/` under the nearest dbt project, falling back to the working directory. Use `--project-dir` to choose the project and `--target-path` to choose another artifact folder. For example, this reads `finance/out/`.

```sh
dbtv serve --project-dir ./finance --target-path out
```

Pass the same target path to generation and preview. Set it explicitly if your project uses a legacy or templated `target-path` in `dbt_project.yml`. For `dbtv apply`, a relative `--output-dir` starts at your working directory.

## Preview locally

If you already have a manifest, run `dbtv serve` directly. It serves the bundled viewer and adjacent dbt JSON without running dbt, querying your warehouse or changing project files. Native `dbt docs serve` can write dbt’s own viewer back to disk.

The preview binds to `127.0.0.1` by default and has no authentication. Changing `--host` can expose your docs to other machines.

### Browse the catalog

Press **Ctrl+K**, **⌘K** or **/** to search by resource name, path, column, schema, tag or description. Press **Enter** to open documentation or **Shift+Enter** to [explore lineage](lineage.md).

On desktop, drag the divider to resize the catalog tree. It stays visible beside resource details so you can switch models directly. Use the panel icon to collapse or reopen it, or to open the tree on a small screen. The back arrow returns to your previous resource, filtered list or graph. Direct links open the linked resource or graph.

## Publish an existing build

Keep your current generation step and run `dbtv apply` after it succeeds.

```sh
dbt docs generate && dbtv apply
```

**`dbtv apply` overwrites `target/index.html` without a prompt or backup.** It validates the manifest first and leaves the JSON files unchanged. Repeat this step each time you regenerate docs.

To preserve the original site, export the existing artifacts to a separate, clean directory and publish that directory.

```sh
dbtv apply --output-dir site
```

Keep these files together on your static host. Restrict access because the manifest can include SQL and project metadata.

```text
site/
  index.html
  manifest.json
  catalog.json    (optional)
```

## Download the HTML

[Download index.html](https://github.com/dingo4dev/dbtv/releases/latest/download/index.html) from the latest GitHub release. After running `dbt docs generate`, replace `target/index.html` with the downloaded file and serve that directory. To use the file directly from disk, [open the JSON files manually](#use-the-viewer-offline).

The examples below stage the file before replacing the existing viewer. Run one after generation. To pin a specific release such as 1.0.1, change `latest/download` to `download/v1.0.1`.

**Bash**

```bash
(
  set -eu
  url=https://github.com/dingo4dev/dbtv/releases/latest/download/index.html
  tmp=$(mktemp target/.dbtv-XXXXXX)
  trap 'rm -f -- "$tmp"' EXIT
  curl -fsSL "$url" -o "$tmp"
  grep -q 'id="dbt-data">null</script>' "$tmp"
  chmod 644 "$tmp"
  mv -f "$tmp" target/index.html
)
```

**PowerShell**

```powershell
$url = 'https://github.com/dingo4dev/dbtv/releases/latest/download/index.html'
$tmp = Join-Path 'target' ([IO.Path]::GetRandomFileName())
try {
    Invoke-WebRequest -Uri $url -OutFile $tmp -ErrorAction Stop
    if (-not (Select-String -LiteralPath $tmp -SimpleMatch 'id="dbt-data">null</script>' -Quiet)) {
        throw 'Expected the standalone dbtv viewer.'
    }
    Move-Item -LiteralPath $tmp -Destination 'target/index.html' -Force -ErrorAction Stop
} finally {
    if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp }
}
```

For releases, verify downloads against the accompanying `SHA256SUMS`. The download examples check the viewer format only.

## Use the viewer offline

1. Open the downloaded HTML in a browser. Browsers restrict access to neighboring files on disk, so choose **Open project** and select `manifest.json` and optionally `catalog.json` together. You can also drop them onto the page.
2. To switch projects, select the project name in the header and choose **Choose files**.
3. To share an offline snapshot, select the project name and choose **Save HTML**. This also works on a hosted site. The saved file opens without separate JSON files or a server.

**Share snapshots carefully.** A saved file contains SQL, metadata and test definitions, including hidden resources. Anyone who receives it can read them. Local file selection and export run in the browser. Favorites, recent items and theme preferences use browser storage when available.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| dbtv can’t find a manifest | Check `--target-path` and JSON output. The viewer reads [manifest.json](https://docs.getdbt.com/reference/artifacts/manifest-json) or, if absent, a compatible `metadata.json` containing a dbt `nodes` dictionary. |
| Column types or statistics are missing | [catalog.json](https://docs.getdbt.com/reference/artifacts/catalog-json) supplies database metadata. You can still browse resources and lineage with just a manifest. Check **Project files** for warnings. |
| A warning mentions different dbt runs or catalog errors | Regenerate the catalog alongside the manifest before relying on database column types or statistics. dbtv reports these warnings in the terminal and under **Project files**. |
| dbt v2 generated only Parquet files or kept an old catalog | Enable JSON output. On dbt 2.0.12 with DuckDB, `dbtv generate --write-json --write-catalog` refreshed both files. Check flag support for your [dbt version](https://docs.getdbt.com/reference/commands/cmd-docs) and adapter. |

When dbt exports a separate site with `--output-dir`, dbtv copies the JSON from the target into that site. Use `--no-compile` only when you intend to reuse existing metadata.

## Upgrade or remove dbtv

Run `uv tool upgrade dbtv` for a PyPI installation. Then run `dbtv apply` again to update any existing site. To restore dbt’s original viewer, run `dbt docs generate` without the apply step. To remove the CLI, run `uv tool uninstall dbtv`.

To pin a release, use `uv tool install "dbtv==1.0.1"`. You can also install a wheel from [GitHub Releases](https://github.com/dingo4dev/dbtv/releases) or run `uv tool install .` in a [source checkout](../CONTRIBUTING.md). Here is a pinned wheel example.

```sh
uv tool install https://github.com/dingo4dev/dbtv/releases/download/v1.0.1/dbtv-1.0.1-py3-none-any.whl
```

To upgrade a GitHub installation, use `uv tool install --reinstall` with the new wheel URL.
