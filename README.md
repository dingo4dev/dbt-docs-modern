# Material Docs for dbt

Replace the generated dbt `index.html` with [dist/index.html](dist/index.html). The file contains the entire app. It reads the project from the adjacent JSON files when served over HTTP or HTTPS.

## Replace the dbt viewer

1. Generate your docs and make sure the published directory contains [manifest.json](https://docs.getdbt.com/reference/artifacts/manifest-json) and, for database types and statistics, [catalog.json](https://docs.getdbt.com/reference/artifacts/catalog-json).
2. Copy only `dist/index.html` over the generated `index.html`. Repeat the copy after each docs generation that overwrites it. The same HTML works for different projects.
3. Open the published URL, for example `https://docs.example.org/finance/`. Refresh to read updated JSON. For local testing, run `python -m http.server 8080 --bind 127.0.0.1 --directory target` and open [localhost:8080](http://localhost:8080/).

```text
target/
  index.html      ← replace this file
  manifest.json   ← dbt project metadata and dependencies
  catalog.json    ← optional database columns and statistics
```

The viewer only looks in the current directory. If `manifest.json` is missing, a manifest named `metadata.json` also works. It must contain the dbt `nodes` dictionary. A missing or unreadable catalog leaves the manifest available. Check **Project files** for catalog status.

For [dbt Docs v2](https://docs.getdbt.com/reference/commands/cmd-docs), use `dbt docs generate --write-json --write-catalog` to request the JSON artifacts. This viewer reads JSON, so a Parquet-only site needs the JSON files generated as well.

**Using `dbt docs serve` locally?** dbt 2.0.12 regenerates its own `index.html` on startup. Start the server first, copy the replacement into its target directory, then refresh the browser. A static HTTP server leaves the file in place.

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

Development and production share the [same entry point](src/main.tsx). The [dbt Neutral theme](src/themes/dbt-neutral/dbtNeutralTheme.ts) extends Astryx Neutral with orange actions, selected resources and lineage paths. Text accents adapt to light and dark surfaces. React 19 renders the Astryx theme, resize handle and selector controls. Vue handles navigation, project data and the graph.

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

Vue 3 and [Vue Flow](https://vueflow.dev/) render the workspace. [Dagre](https://github.com/dagrejs/dagre) runs in an inline worker. CSS Modules and [Open Props](https://open-props.style/) connect the Vue interface to Astryx theme tokens. See the [rebuild notes](REBUILD_PLAN.md) for design choices and regression checks. Third-party notices are in **Project files**.

## Credits

Built by [Stanley Law](https://github.com/dingo4dev). Inspired by [dbt-docs](https://github.com/dbt-labs/dbt-docs). See also the [medallion example project](https://github.com/dingo4dev/dbt-medallion-demo).

## License

MIT
