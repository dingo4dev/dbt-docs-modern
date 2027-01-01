# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## dbtv

dbtv is a Vue 3 catalog and interactive lineage viewer. The Python CLI packages the same single HTML file. It reads neighboring dbt artifacts over HTTP or HTTPS and supports local file selection when opened from disk. See [README.md](README.md) for usage and [REBUILD_PLAN.md](REBUILD_PLAN.md) for design decisions and acceptance checks.

## Development

Use Node.js 24 and npm. Run `npm ci` for a clean install, `npm run dev` for Vite with the fixtures from `data/`, and `npm run preview` to serve the production file.

- `npm test` runs the data, serialization and layout tests.
- `npm run build` regenerates the tracked `dist/index.html` for use beside the generated JSON files. Keep project data out of this file.
- `npm run release:build` builds the viewer and Python distributions under `build/release/` and tests the packaged CLI. The runtime package in `python/dbtv/` uses the Python standard library.
- `npm run test:browser` tests the hosted viewer and its offline export in Chrome or Chromium. Set `CHROME_PATH` if browser discovery fails.
- `npm run build -- --artifacts "../project/target" --out build/private.html` embeds a specific project for offline use.
- `npm run theme:build` regenerates dbt Neutral from its source in `src/themes/dbt-neutral`. The application has one build, `dist/index.html`. Check it with `npx astryx doctor --built dist`.

## Code map

| Path | Responsibility |
| --- | --- |
| `src/App.vue`, `src/Workspace.vue` | Open and replace projects, manage the shell and keep inactive catalog and graph views mounted and inert. |
| `src/lib/artifacts.js` | Normalize manifest and optional catalog data. Shared by the build and the browser. |
| `src/lib/project.js` | Index by unique ID, preserve versions, resolve upstream and downstream links, build the tree and search index. |
| `src/lib/workspace.js` | Hash routes, focus, scopes, filtering, recents, favorites, theme and shortcuts. |
| `src/lib/portable.js` | Same-directory HTTP lookup, local file selection, embedded snapshots and browser export. |
| `src/graph/` | Vue Flow workspace, card geometry, Dagre layout worker, overview, inspector, graph filters and controls. |
| `src/catalog/` | Resource table, tree, docs, column descriptions and source or compiled code. |
| `src/components/` | Shared icons, dialogs, popovers, search and resource lists. |
| `src/main.tsx`, `src/themes/dbt-neutral/` | Astryx theme provider, Vue mount and portal for the scope control. The orange theme extends the packaged Neutral theme. |
| `src/workspace.module.css`, `src/theme.css` | Astryx token mapping, shared controls, touch and reduced-motion rules. |
| `scripts/pack.mjs`, `scripts/build.mjs` | Build with Vite and vite-plugin-singlefile, check the output count, inline third-party notices and insert escaped data. |

## Invariants

- Bundle icons, styles, scripts and the worker locally. Keep the embedded viewer usable with the network disabled. In development, Save HTML is disabled because the module scripts still depend on the dev server.
- Use `serialize` for JSON data inside HTML. Render dbt content as text. Preserve the distinction between test definitions and run results.
- Use `unique_id` for identity. Treat `parent_map` as authoritative per resource, falling back to `depends_on.nodes`. Preserve unmatched columns and ambiguous names.
- Keep the unfiltered project index separate from the graph subset. A click changes selection. Focus and scope determine membership. Layout defines positions and the viewport controls what the user sees.
- Keep the worker input limited to IDs, dimensions, topology and layout flags. Keep Vue Flow's handle bounds in sync with the card styles. Test large graphs at overview and detail zoom.
- Verify direct file opening, navigation back to the graph, compact touch layouts and a saved copy after changes to the build or UI.

<!-- ASTRYX:START -->
Astryx v0.7.36 · 180 components
CLI: run every command as `npx astryx <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.tsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";
  reset.css makes the page follow the OS light/dark setting. Existing app whose own colors don't follow it (no light-dark() or prefers-color-scheme): add :where(html:not([data-theme])) { color-scheme: light } after the imports, plus .dark { color-scheme: dark } if it puts .dark on <html>. A <Theme> doesn't change the app's own colors.

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.
Before you deliver a build, run `astryx doctor --built <dir>`; don't deliver it if it fails.
When asked to share a page as one file, run `astryx experimental export <page.tsx>`: the file opens anywhere and its controls work; `--reverse` gets the source back.

RULES:
- No <div> — components handle all layout and spacing.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then tokens (var(--color-*|--spacing-*|--radius-*)). No raw hex/px. No StyleX/Tailwind compiler here — don't use xstyle/utility classes directly. Some templates use StyleX and need a compiler plugin; see `astryx docs styling-overview`.
- Palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app, never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page. Run `astryx theme add <slug>` to import; in code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any raw <div>/<span>, imported .css/@apply, or hardcoded #hex/px with the component or a token.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->
