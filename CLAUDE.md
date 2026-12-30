# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Material Docs for dbt

Material Docs is a Vue 3 catalog and interactive lineage viewer. The production deliverable is one HTML file that opens directly from disk. See [README.md](README.md) for usage and [REBUILD_PLAN.md](REBUILD_PLAN.md) for design decisions and acceptance checks.

## Development

Use Node.js 24 and npm. Run `npm ci` for a clean install, `npm run dev` for Vite with the fixtures from `data/`, and `npm run preview` to serve the production file.

- `npm test` runs the data, serialization and layout tests.
- `npm run build` regenerates the tracked `dist/index.html` with the sample project.
- `npm run test:browser` tests a copy of the sample HTML offline in Chrome or Chromium. Set `CHROME_PATH` if browser discovery fails.
- `npm run build -- --artifacts "../project/target" --out build/private.html` creates an export from another project. Keep private SQL and metadata out of the tracked sample.
- `npm run build -- --viewer --out build/viewer.html` creates the viewer with no embedded project. It offers local import and can load adjacent artifacts over HTTP.

## Code map

| Path | Responsibility |
| --- | --- |
| `src/App.vue`, `src/Workspace.vue` | Open and replace projects, manage the shell and keep inactive catalog and graph views mounted and inert. |
| `src/lib/artifacts.js` | Normalize manifest and optional catalog data. Shared by the build and the browser. |
| `src/lib/project.js` | Index by unique ID, preserve versions, resolve upstream and downstream links, build the tree and search index. |
| `src/lib/workspace.js` | Hash routes, focus, scopes, filtering, recents, favorites, theme and shortcuts. |
| `src/lib/portable.js` | Embedded startup, file selection, optional HTTP lookup and browser export. |
| `src/graph/` | Vue Flow workspace, card geometry, Dagre layout worker, overview, inspector, graph filters and controls. |
| `src/catalog/` | Resource table, tree, docs, column descriptions and source or compiled code. |
| `src/components/` | Shared icons, dialogs, popovers, search and resource lists. |
| `src/theme.css` | Light and dark OKLCH tokens, shared controls, touch and reduced-motion rules. Component styles use CSS Modules. |
| `scripts/pack.mjs`, `scripts/build.mjs` | Build with Vite and vite-plugin-singlefile, check the output count, inline third-party notices and insert escaped data. |

## Invariants

- Bundle icons, styles, scripts and the worker locally. Keep the embedded viewer usable with the network disabled. In development, Save HTML is disabled because the module scripts still depend on the dev server.
- Use `serialize` for JSON data inside HTML. Render dbt content as text. Preserve the distinction between test definitions and run results.
- Use `unique_id` for identity. Treat `parent_map` as authoritative per resource, falling back to `depends_on.nodes`. Preserve unmatched columns and ambiguous names.
- Keep the unfiltered project index separate from the graph subset. A click changes selection. Focus and scope determine membership. Layout defines positions and the viewport controls what the user sees.
- Keep the worker input limited to IDs, dimensions, topology and layout flags. Keep Vue Flow's handle bounds in sync with the card styles. Test large graphs at overview and detail zoom.
- Verify direct file opening, navigation back to the graph, compact touch layouts and a saved copy after changes to the build or UI.
