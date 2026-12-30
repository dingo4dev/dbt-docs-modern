# Material Docs for dbt

[Open the sample viewer](dist/index.html) by downloading the HTML file and opening it in a modern browser. It contains the Jaffle Shop documentation, graph, scripts and styles. You can move it to an empty folder and use it offline.

## Explore lineage

The sample opens on `fct_orders`. Select `stg_orders` to see its connections, choose **Open docs** and look under **Code**. Use the back arrow beside the breadcrumbs to return to the same position in the graph. It also returns to a filtered catalog or the previous resource when you follow a dependency. **Focus here** changes which resource the graph follows.

| Control | Effect |
| --- | --- |
| Direct | Show the focused resource, its inputs and its immediate consumers. |
| All related | Follow upstream dependencies and downstream consumers recursively. |
| Full DAG | Include disconnected resources across the project. |
| Layout | Choose horizontal or vertical flow, right-angle links or a summary by layer. **Explore layer** lists the resources in a group. |
| Filters | Choose resource types or include test definitions and hidden resources. Both are hidden by default. |
| Resource list | Search the visible resources and jump to a card. Use this to navigate dense graphs with the keyboard. |

Drag a card to move it, drag the background to pan and use the wheel, pinch or zoom buttons to scale. **Fit graph** brings all visible cards into view. **Reset layout** restores automatic placement and default column expansion. On small screens, a compact arrangement keeps immediate neighbors together. Large graphs switch to an overview at low zoom. Select a resource to see its full card.

Use **Ctrl+K**, **⌘K** or **/** to find a resource by name, path, column, schema, tag or description. **Enter** opens its documentation and **Shift+Enter** focuses its lineage. **Escape** dismisses dialogs and exits fullscreen. The **Catalog** includes a nested file tree, sorting, grouping, filters, favorites and recently viewed resources.

## Use your own project

1. Run `dbt docs generate` in your dbt project.
2. Open the sample HTML. Select the project name in the header, then **Choose files**. Select `target/manifest.json` and optionally `target/catalog.json` together. You can also drop the files into that dialog.
3. Select the new project name and **Save HTML**. Open the downloaded copy to use that project offline. Importing files alone leaves the original HTML unchanged.

The manifest supplies resource dependencies, descriptions, code and test definitions. A matching catalog adds database metadata and column types. Columns describe individual resources. Links show resource dependencies. Test definitions do not indicate whether a test passed.

**Share carefully.** The saved HTML contains the project's SQL, metadata and test definitions, including hidden resources. Anyone with the file can read them. Local file selection and export run in your browser. Favorites, recent items and theme preferences use browser storage when available.

## Build

Use Node.js 24 and npm. Install dependencies from the lockfile, then build the bundled example.

```sh
npm ci
npm run build
```

The only production artifact is `dist/index.html`. To create a private export without replacing the tracked sample, choose a separate output path. Paths are relative to the repository unless absolute.

```sh
npm run build -- --artifacts "../my-dbt-project/target" --out build/my-project.html
```

For a reusable viewer with no project embedded, run the following command.

```sh
npm run build -- --viewer --out build/viewer.html
```

Opened locally, this viewer asks for files. When served over HTTP it looks for a manifest and optional catalog beside the HTML, then under `/demo/` and `/`. An embedded build always uses its own data first. No separate JavaScript, styles, fonts or worker files are needed in either mode.

## Develop and test

```sh
npm run dev
npm test
npm run build
npm run test:browser
```

The development server reads the fixtures in `data/`. Run `npm run preview` to serve the production build. **Save HTML** is available in production builds.

The browser suite uses Playwright Core with a local Chrome or Chromium installation. Set `CHROME_PATH` to the executable if needed. It copies the sample build into an empty folder, disables networking, checks desktop and emulated touch interactions, reopens a saved project and exercises a synthetic 1,000-resource graph.

Vue 3 and [Vue Flow](https://vueflow.dev/) render the workspace. [Dagre](https://github.com/dagrejs/dagre) runs in an inline worker. CSS Modules, [Open Props](https://open-props.style/) and local design tokens style the interface. See the [rebuild notes](REBUILD_PLAN.md) for design choices and regression checks. Third-party notices are in **Project files**.

## Credits

Built by [Stanley Law](https://github.com/dingo4dev). Inspired by [dbt-docs](https://github.com/dbt-labs/dbt-docs). See also the [medallion example project](https://github.com/dingo4dev/dbt-medallion-demo).

## License

MIT
