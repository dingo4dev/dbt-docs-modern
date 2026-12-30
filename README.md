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

## Explore lineage

Try the Jaffle Shop sample with `npm run dev`. It opens on `fct_orders`. Select `stg_orders` to see its connections, choose **Open docs** and look under **Code**. Use the back arrow beside the breadcrumbs to return to the same position in the graph. It also returns to a filtered catalog or the previous resource when you follow a dependency. **Focus here** changes which resource the graph follows.

| Control | Effect |
| --- | --- |
| Direct | Show the focused resource, its inputs and its immediate consumers. |
| All related | Follow upstream dependencies and downstream consumers recursively. |
| Full DAG | Include disconnected resources across the project. |
| Layout | Choose horizontal or vertical flow, right-angle links or a summary by layer. **Explore layer** lists the resources in a group. |
| Filters | Choose resource types or include test definitions and hidden resources. Both are hidden by default. |
| Resource list | Search the visible resources and jump to a card. Use this to navigate dense graphs with the keyboard. |

Drag a card to move it, drag the background to pan and use the wheel, pinch or zoom buttons to scale. **Fit graph** brings all visible cards into view. **Reset layout** restores automatic placement and default column expansion. On small screens, a compact arrangement keeps immediate neighbors together. Large graphs switch to an overview at low zoom. Select a resource to see its full card.

### Trace a column

Expand a card with its chevron. **View all columns** reveals the remaining fields inside the card. Select a column row to trace its inputs and consumers. Try `fct_orders.credit_card_amount` to see how the payment method and amount feed a conditional sum. **Direct only** limits the trace to one hop, and **SQL evidence** shows the expression behind each link. **Back to graph** restores the resource view.

The viewer reads SQL projections from the manifest, preferring compiled SQL. It can follow aliases, CTEs, simple wildcards and expressions such as conditional sums. A field marked **SQL** comes from a query without matching column metadata. Ambiguous names, unsupported syntax, Python models, hidden resources and filters can leave gaps. An empty trace means that no supported link was found. The graph cannot track individual database records.

Use **Ctrl+K**, **⌘K** or **/** to find a resource by name, path, column, schema, tag or description. **Enter** opens its documentation and **Shift+Enter** focuses its lineage. **Escape** dismisses dialogs and exits fullscreen. The **Catalog** includes a nested file tree, sorting, grouping, filters, favorites and recently viewed resources.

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

The default output is just `dist/index.html` with no sample data. The older `--viewer` flag also produces this behavior. To embed a specific project or the offline example, choose a separate output path.

```sh
npm run build -- --artifacts "../my-dbt-project/target" --out build/my-project.html
npm run build -- --artifacts data --out build/sample.html
```

### Theme

Development and production share the [same entry point](src/main.tsx). The [dbt Neutral theme](src/themes/dbt-neutral/dbtNeutralTheme.ts) extends Astryx Neutral with orange actions, selected resources and lineage paths. Text accents adapt to light and dark surfaces. React 19 renders the Astryx theme and scope selector. Vue handles navigation, project data and the graph.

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
