# dbtv

Browse a dbt catalog, explore the graph and trace individual columns in one portable HTML file. Use the Python CLI for repeat builds or [download the viewer](#download-the-html) to replace dbt's generated `index.html`. Neither option requires Node.js.

## Install and preview

Install dbtv 1.0.0 directly from [GitHub Releases](https://github.com/dingo4dev/dbt-docs-modern/releases/tag/v1.0.0) with [uv](https://docs.astral.sh/uv/getting-started/installation/). The wheel includes the viewer and has no runtime dependencies beyond Python 3.10 or newer.

```sh
uv tool install https://github.com/dingo4dev/dbt-docs-modern/releases/download/v1.0.0/dbtv-1.0.0-py3-none-any.whl
```

For a release available on [PyPI](https://pypi.org/project/dbtv/), use `uv tool install dbtv`. From a source checkout, run `uv tool install .` in the repository root. It uses the included [dist/index.html](https://github.com/dingo4dev/dbt-docs-modern/blob/main/dist/index.html).

In your dbt project, use the same shell where `dbt` and your adapter already work.

```sh
dbtv docs generate
dbtv docs serve
```

The first command runs `dbt docs generate` and installs the viewer after dbt succeeds. The second opens [localhost:8080](http://localhost:8080/) using the bundled viewer. Press **Ctrl+C** to stop. If you already have the JSON files, skip generation and run `dbtv serve`. Preview does not run dbt or write project files.

| Command | Short form | Example |
| --- | --- | --- |
| `dbtv docs generate` | `dbtv generate` | `dbtv generate --target prod --profiles-dir ./profiles` |
| `dbtv docs serve` | `dbtv serve` | `dbtv serve --port 8090 --no-open` |
| `dbtv apply` | | `dbtv apply --target-path build/target --output-dir site` |

Generation forwards your arguments to the `dbt` executable on `PATH` and returns dbt's error code if it fails. If your dbt installation is local to a uv project, run `uv run dbtv generate` from that project. Installing dbtv leaves your dbt environment alone. Only generation needs dbt.

## Add dbtv to a publishing job

Keep your existing generation step. Add `dbtv apply` after it succeeds.

```sh
dbt docs generate && dbtv apply
```

**This overwrites `target/index.html`, including custom HTML, without a prompt or backup.** In-place replacement leaves the JSON unchanged. Repeat the step each time you regenerate docs. For a separate export, run `dbtv apply --output-dir site` against existing artifacts and publish the `site/` directory. It gets just the viewer, a manifest and the optional catalog. Use a clean destination to avoid mixing projects.

Publish these files together. Limit access to the intended audience because the manifest can contain SQL and project metadata.

```text
target/
  index.html
  manifest.json
  catalog.json    (optional)
```

For a nonstandard artifact directory, pass `--target-path` to each command. Relative target paths resolve under `--project-dir`, the nearest dbt project or the current directory. For example, `dbtv serve --project-dir ./finance --target-path out` reads `finance/out/`. Use an explicit path for a legacy or templated `target-path` in `dbt_project.yml`. The `--output-dir` for `apply` is relative to the working directory.

**Artifact formats.** The viewer reads [manifest.json](https://docs.getdbt.com/reference/artifacts/manifest-json) beside the HTML. If absent, it accepts a manifest named `metadata.json` containing a dbt `nodes` dictionary. [catalog.json](https://docs.getdbt.com/reference/artifacts/catalog-json) supplies database column types and statistics. A missing or unreadable catalog leaves the manifest usable. Check **Project files** for catalog warnings.

**dbt v2.** A [Parquet-only site](https://docs.getdbt.com/reference/commands/cmd-docs) needs JSON artifacts for dbtv. Leave JSON output enabled. With dbt 2.0.12 and DuckDB, `dbtv generate` wrote a manifest and left any existing catalog in place. Use `dbtv generate --write-json --write-catalog` to refresh both. Check the files for your version and adapter. If dbt writes a separate site with `--output-dir`, dbtv copies the JSON from the target into that site. Use `--no-compile` only when you intend to reuse existing metadata.

**Catalog warnings.** dbtv warns in the terminal and under **Project files** if the manifest and catalog have different dbt run IDs or if dbt reported errors collecting the catalog. You can still explore the graph. Refresh the catalog before relying on column types and statistics.

**Local preview.** Use `dbtv serve` because native `dbt docs serve` can regenerate its own HTML. dbtv serves only the viewer and the adjacent dbt JSON. It binds to `127.0.0.1` by default. Changing `--host` can expose documentation to other machines. This preview server has no authentication.

## Download the HTML

Download [index.html from the latest GitHub release](https://github.com/dingo4dev/dbt-docs-modern/releases/latest/download/index.html). After generating your project files, copy the download over `target/index.html`. Serve that directory through your existing static host. For a local copy, open the HTML directly and [select the JSON files](#use-the-viewer-offline).

For repeat downloads, use one of the following examples after a successful docs build. To pin a release, replace `latest/download` with `download/v1.0.0` for version 1.0.0. Each example stages the download before replacing the viewer.

**Bash**

```bash
(
  set -eu
  url=https://github.com/dingo4dev/dbt-docs-modern/releases/latest/download/index.html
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
$url = 'https://github.com/dingo4dev/dbt-docs-modern/releases/latest/download/index.html'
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

## Upgrade

For a GitHub installation, run `uv tool install --reinstall` with the wheel URL from the new release. For a PyPI installation, run `uv tool upgrade dbtv`. Run `dbtv apply` again to update an existing site. `uv tool uninstall dbtv` removes the CLI. To restore dbt's original viewer, run `dbt docs generate` without the apply step.

## Browse the Catalog

After loading a project, the viewer opens **Catalog**. On desktop, drag the divider to resize the project tree, or use the panel icon to collapse and reopen it. The tree stays beside resource details. Choose a second resource to switch directly, or use the back arrow to return to the previous resource or filtered list. On small screens use the panel icon to open the tree.

Use **Ctrl+K**, **⌘K** or **/** to find a resource by name, path, column, schema, tag or description. **Enter** opens its documentation and **Shift+Enter** focuses its lineage. Direct links to a resource or graph still open that view.

## Explore lineage

Try the Jaffle Shop sample with `npm run dev`. Open **Lineage** to explore `fct_orders`. Select `stg_orders` to see its connections, choose **Open docs** and look under **Code**. Use the back arrow beside the breadcrumbs to return to the same position in the graph. **Focus here** changes which resource the graph follows.

| Control | Effect |
| --- | --- |
| Direct | Show the focused resource, its inputs and its immediate consumers. |
| All related | Follow upstream dependencies and downstream consumers recursively. |
| Full DAG | Include disconnected resources across the project. |
| Custom | Apply dbt selectors to the entire project. Clear the selectors to return to the previous preset. |
| Layout | Choose horizontal or vertical flow, right-angle links or a summary by layer. **Explore layer** lists the resources in a group. |
| Filters | Choose resource types or include test definitions and hidden resources. Both are hidden by default. |
| Resource list | Search the visible resources and jump to a card. Use this to navigate dense graphs with the keyboard. |

Drag a card to move it, drag the background to pan and use the wheel, pinch or zoom buttons to scale. **Fit graph** brings all visible cards into view. **Reset layout** restores automatic placement and default column expansion. On small screens, a compact arrangement keeps immediate neighbors together. Large graphs switch to an overview at low zoom. Select a resource to see its full card.

Click or tap a blank part of the canvas to clear the pin, any trace and the selection highlights. Your selectors, column expansion and graph layout are preserved. All ordinary cards stay fully visible while you explore. Only an excluded resource temporarily revealed by a column path appears muted.

Right-click a target or focus it and press **Shift+F10** to open its menu. **Escape** closes the menu without changing the pin.

| Target | Available actions |
| --- | --- |
| Canvas | Clear highlights, fit or reset the graph, change zoom, toggle tests, browse resources or switch fullscreen. |
| Resource | Open documentation, focus the graph, expand or collapse columns, inspect connections, show upstream or downstream resources, or exclude the resource. |
| Column | Pin or clear lineage, open a full trace, or open documentation. Within a full trace, inspect SQL evidence or trace from another column. |
| Layer | Explore the layer or zoom to it. |

**Show upstream** and **Show downstream** update `--select` and keep existing exclusions. **Exclude from graph** adds the resource to `--exclude`. When starting from a preset, the viewer fills in the equivalent selector so the remaining graph stays in scope. **Clear selectors** returns to that preset.

### Select resources

Enter expressions in **`--select`** and **`--exclude`**, then press **Enter** or **Apply**. On smaller screens use the **`--select`** button to open the fields. Leave select blank to start with the whole project. Exclusions remove matches, and the visibility filters still apply. The graph URL preserves the expressions.

| Example | Result |
| --- | --- |
| `+fct_orders` | All ancestors and the model itself. Exclude `raw_payments` to keep five visible resources in Jaffle Shop. |
| `1+stg_orders+2` | One level upstream and two levels downstream. |
| `@stg_orders` | The model, all of its descendants and their ancestors. |
| `stg_* tag:hourly` | Resources matching either the name pattern or the tag. |
| `path:models/staging,tag:hourly` | Resources in this directory that also have the tag. |
| `source:payments`, `package:jaffle_shop`, `fqn:marts.core` | Match a source, package or qualified name. |

The viewer evaluates these common selectors locally. Unsupported methods show an error and leave the last valid selection intact. An expression with no matches gives an empty graph. **Show tests** reveals test definitions with dashed outlines. Their appearance does not indicate run results.

### Trace a column

Expand a card with its chevron. **View all columns** reveals the remaining fields. Hover or focus a column to highlight its inputs and consumers. Pause briefly to expand connected cards, including those beyond the current selection. Click, tap or press **Enter** to pin the path. **Clear** or **Escape** restores the original view.

Try selecting `+fct_orders` and excluding `stg_orders`, then trace `fct_orders.order_id`. The excluded model reappears temporarily in gray with an **Excluded** label. Its linked column and arrows stay highlighted. **Full trace** isolates the path, **Direct only** limits it to one hop, and **Back to graph** returns to the pin.

Solid links follow SQL projections from the manifest, preferring compiled SQL. **SQL evidence** shows the expressions behind them. Try `fct_orders.credit_card_amount` to see how two inputs feed a conditional sum. A field marked **SQL** comes from a query without matching column metadata.

Dotted **Inferred** links are possible matches. When a projection is unavailable, the viewer looks for an unambiguous column of the same name on a direct parent. Several inferred links can appear in sequence. Check these against the transformation code before relying on them. Missing metadata, ambiguous names and hidden resources can still leave gaps.

## Use the viewer offline

1. When you double-click the HTML, browsers restrict access to neighboring files. Use **Open project** and select `manifest.json` and optionally `catalog.json` together, or drop them onto the page.
2. To switch projects, select the project name in the header, then **Choose files**.
3. To keep a portable snapshot, select the project name and **Save HTML**. This works on the hosted viewer too. A saved copy contains its own project and opens offline without looking for adjacent files.

The manifest supplies resource dependencies, descriptions, code and test definitions. A matching catalog adds database metadata and column types. Test definitions do not indicate whether a test passed.

**Share carefully.** The saved HTML contains the project's SQL, metadata and test definitions, including hidden resources. Anyone with the file can read them. Local file selection and export run in your browser. Favorites, recent items and theme preferences use browser storage when available.

## Build

Use Node.js 24 and npm. Install dependencies from the lockfile, then build the reusable viewer.

```sh
npm ci
npm run build
```

The build checks that the reusable `dist/index.html` is below 1 MiB before adding project data. It removes unused Astryx class rules and packs the inline JavaScript with gzip. Opening the viewer requires a modern browser with `DecompressionStream` support. The older `--viewer` flag also produces this viewer. To embed a specific project or the offline example, choose a separate output path.

```sh
npm run build -- --artifacts "../my-dbt-project/target" --out build/my-project.html
npm run build -- --artifacts data --out build/sample.html
```

### Theme

Development and production share the [same entry point](https://github.com/dingo4dev/dbt-docs-modern/blob/main/src/main.tsx). The [dbt Neutral theme](https://github.com/dingo4dev/dbt-docs-modern/blob/main/src/themes/dbt-neutral/dbtNeutralTheme.ts) extends Astryx Neutral with orange actions, selected resources and lineage paths. Text accents adapt to light and dark surfaces. React 19 renders the Astryx theme, resize handle and selector controls. Vue handles navigation, project data and the graph.

After editing the theme source or upgrading Astryx, run `npm run theme:build` and commit the generated theme files alongside the source. Vite inlines the theme, Figtree fonts, application and worker in `dist/index.html`.

## Develop and test

```sh
npm run dev
npm test
npm run build
npm run test:browser
npx astryx doctor --built dist
```

The development server reads the fixtures in `data/`. Run `npm run preview` to serve the production build. **Save HTML** is available in production builds.

The browser suite uses Playwright Core with a local Chrome or Chromium installation. Set `CHROME_PATH` to the executable if needed. It tests nested URLs and refreshed artifacts on a local HTTP server. It then disables networking, imports the sample files, opens the exported copy, checks desktop and emulated touch interactions and exercises a synthetic 1,000-resource graph.

Vue 3 and [Vue Flow](https://vueflow.dev/) render the workspace. [Dagre](https://github.com/dagrejs/dagre) runs in an inline worker. CSS Modules and [Open Props](https://open-props.style/) connect the Vue interface to Astryx theme tokens. See the [rebuild notes](https://github.com/dingo4dev/dbt-docs-modern/blob/main/REBUILD_PLAN.md) for design choices and regression checks. Third-party notices are in **Project files**.

### Build the Python package and release files

Use Python 3.10 or newer, uv and the frontend build tools described above. After `npm ci`, run the checks from the repository root.

```sh
npm test
npm run release:build
npm run test:browser
npx astryx doctor --built dist
```

`release:build` rebuilds the viewer, builds a source archive and a wheel from that archive, checks the embedded viewer and MIT license, and runs the Python tests in an isolated environment against the wheel. It writes `index.html`, the wheel, the source archive and `SHA256SUMS` to `build/release/`. It does not publish them.

Keep the versions in `pyproject.toml` and `package.json` in sync. Install the local wheel with `uv tool install ./build/release/dbtv-1.0.0-py3-none-any.whl` to try the release offline. For a public release, use the matching `v<version>` GitHub tag, attach the four files and publish the wheel and source distribution to PyPI. Verify a clean installation and compare the downloaded HTML with the release checksum.

## Credits

Built by [Stanley Law](https://github.com/dingo4dev). Inspired by [dbt-docs](https://github.com/dbt-labs/dbt-docs). See also the [medallion example project](https://github.com/dingo4dev/dbt-medallion-demo).

## License

[MIT](https://github.com/dingo4dev/dbt-docs-modern/blob/main/LICENSE). The HTML includes notices for its bundled dependencies under **Project files**.
