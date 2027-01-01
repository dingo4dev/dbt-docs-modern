# dbtv viewer rebuild

The Lineage workspace is implemented in [Vue 3](src/Workspace.vue), [Vue Flow](https://vueflow.dev/examples/layout/dagre), [Dagre](https://github.com/dagrejs/dagre), [CSS Modules](https://vite.dev/guide/features#css-modules) and [Open Props](https://open-props.style/). The production build is [one HTML file](dist/index.html) that replaces the generated dbt viewer. See [Contributing](CONTRIBUTING.md#build-the-viewer) for the build options.

## Main workflow

Load the sample artifacts, inspect `fct_orders`, follow the arrow from `stg_orders`, open its documentation and go back to the same graph. Keep the project name, search, Catalog and Lineage together in the header. Use Astryx Neutral surfaces, dbt orange for selection and monospace identifiers. A check mark identifies the selected resource independently of color.

The previous viewer at `d2d9f5a` depended on successful JSON requests and fitted a moving force simulation on a timer. Its Full DAG action could close the graph and its node index missed resources outside the manifest's `nodes` collection. The rebuild addresses these issues in the following order.

## Implementation

1. **Index the project once.** [Artifact normalization](src/lib/artifacts.js) merges database columns and documentation. The [resource index](src/lib/project.js) resolves each unique ID and records missing parents. Visibility filters apply after indexing.
2. **Separate graph scope and layout.** [Scope and grouping](src/graph/lineage.js) determine which resources and links appear. [Dagre](src/graph/layout.js) receives measured card dimensions in an [inline worker](src/graph/layout.worker.js). It supplies intermediate points for edges spanning several ranks. In the sample, a direct curve between `stg_orders` and `fct_orders` could cross `customer_orders`.
3. **Support navigation without losing context.** [Vue Flow](src/graph/Lineage.vue) handles dragging, zoom and pan. [Workspace routing](src/lib/workspace.js) separates the inspected resource from the focus and supports browser history. Scope and layout switches reset placement. Expanding columns or filtering a manually zoomed graph keeps the working area in view.
4. **Keep large graphs interactive.** Above 180 nodes the worker uses Dagre's longest-path ranker. Above 300 cards and below 40% zoom, an [SVG overview](src/graph/Overview.vue) uses the same coordinates as the detailed cards. Selecting a node or choosing a list result zooms into its neighborhood. Explicit handle bounds let Vue Flow mount only visible cards in a large graph.
5. **Package one portable document.** [The build](scripts/build.mjs) checks Vite's output count and bundles the viewer without a project by default. [Browser startup](src/lib/portable.js) looks beside the HTML for a manifest and optional catalog. **Save HTML** and `--artifacts` embed a specific project in an offline snapshot.

## References and prototype measurements

| Open-source reference | What to reuse |
| --- | --- |
| [Docglow](https://github.com/docglow/docglow) · [Demo](https://demo.docglow.com/) · [Lineage code](https://github.com/docglow/docglow/blob/main/frontend/src/hooks/useLineage.ts) | Closest dbt example. Study its single-file export, folder grouping and depth controls. |
| [dbt Docs graph source](https://github.com/dbt-labs/dbt-docs/blob/main/src/app/components/graph/graph-viz.js#L7-L14) · [Cytoscape-Dagre demo](https://cytoscape.github.io/cytoscape.js-dagre/) | Reference for a framework-independent graph with selection and context actions. |
| [ELK Layered](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html) · [Svelte Flow example](https://svelteflow.dev/examples/layout/elkjs) | Use fixed connection points and orthogonal routes for dense graphs. Save coordinates and bends for common views at export time. Recompute custom views with Dagre unless live ELK routing justifies the larger file. |
| [OpenMetadata](https://docs.open-metadata.org/v2.1.x/how-to-guides/data-lineage/explore) | Give upstream and downstream separate depth controls. Offer the same dependencies as a searchable impact list. |

### Offline comparison

Each minimal build used the same 23 visible resources and 24 links. All opened over `file://` in Chrome with no further requests and passed selection, drag, pan, zoom, Fit and repeated direction changes. Sizes include the renderer and controls of each prototype. They are uncompressed HTML sizes, so they do not predict the final viewer size or the cost of a dependency in isolation.

| Tested graph prototype | HTML bytes |
| --- | ---: |
| Svelte 4 + D3 + Dagre | 112,437 |
| Preact 10 + D3 + Dagre | 121,748 |
| [Lit 3](https://lit.dev/docs/) + D3 + Dagre | 124,225 |
| Svelte 4 + D3 + Dagre in a [Vite inline worker](https://vite.dev/guide/features.html#web-workers) | 130,171 |
| Vue 3 + D3 + Dagre | 173,912 |
| Svelte 4 + D3 + [d3-dag](https://github.com/erikbrinkman/d3-dag) | 213,769 |
| Svelte 5 + Svelte Flow + Dagre, including controls and minimap | 298,709 |
| Vue 3 + Vue Flow 2 + Dagre, including controls and minimap | 354,256 |
| React 19 + React Flow 12 + Dagre, including controls and minimap | 481,581 |
| Svelte 4 + Cytoscape.js + Dagre | 508,826 |
| Svelte 4 + D3 + ELK at runtime | 1,542,755 |

The initial 200 KB size estimate proved too small for the complete Vue Flow build. The single-file constraint remains. Measure the production builds with and without the sample to separate viewer size from project data. The test fixture and the comparison prototypes use different levels of functionality.

## Acceptance checks

Use [the sample manifest](data/manifest.json) and [catalog](data/catalog.json) as the regression fixture. Count edges from parent to child. Apply visibility filters after indexing.

| Check | Expected result |
| --- | --- |
| Hosted index | A nested site reads the adjacent JSON and picks up regenerated data on reload. Missing files never redirect the viewer to a different project’s artifacts. |
| Viewer opened from disk | Choose the manifest and optional catalog. The saved HTML opens alone without a network connection. Search, code, docs and graph all work. |
| `fct_orders` with tests off | Direct view shows 2 inputs and 4 consumers, 7 nodes and 6 links including the focus. All related shows 11 nodes and 11 links. |
| Full DAG | With tests and `docs.show=false` hidden, 23 nodes and 24 links. With both included, 49 nodes and 52 links. Both `dim_customers` versions remain addressable. |
| Data fidelity | `fct_orders.order_id` combines its description with catalog type `NUMBER`. The source `payments.orders` links to `hidden_model` when hidden resources are included. No invented column types or test outcomes. |
| Graph interaction | Initial Fit contains all direct nodes at desktop width. Toggle tests, resize, drag, zoom, inspect and return from docs without a blank view or a jump on the next pan. Full DAG keeps the graph open. |
| Column lineage | `fct_orders.order_id` traces to `stg_orders.order_id` and `raw_orders.ID`. `fct_orders.credit_card_amount` has 5 links across 4 resources. Arrows meet the corresponding rows on desktop and narrow touch screens. |
| Inline expansion | **View all 10 columns** on `dim_customers v1` reveals `total_order_amount` on the card. Tracing `email` finds no supported link. Returning keeps the card expanded. |

The [SQL reader](src/lib/projections.js) resolves projected values against declared parents. The [column index](src/lib/columns.js) follows each direction separately to avoid treating two inputs to an aggregate as dependencies of each other. Run history and additional runtime layout engines remain out of scope.

Run `npm test`, `npm run build` and `npm run test:browser`. The [browser tests](tests/browser.mjs) include the Jaffle Shop fixture, replacement and re-export of a project, a narrow touch viewport and a synthetic 1,000-resource graph with 1,260 links. These checks use Chromium. Test real mobile Safari and representative production manifests separately.
