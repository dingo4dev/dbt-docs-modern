dbtv turns your dbt docs into a searchable catalog with an interactive lineage graph.

- **Replace dbt’s `index.html`** without changing how you host your docs.
- **Trace columns** upstream and downstream. Hover to preview a path or click to pin it.
- **Share one HTML file** that opens offline with the catalog and lineage included.

## Quick start

Run these commands from your dbt project in a shell where `dbt` is available.

```sh
uv tool install dbtv
dbtv docs generate
dbtv docs serve
```

`generate` replaces `target/index.html` without a backup. `serve` opens a local preview.

[Read the user guide](https://github.com/dingo4dev/dbtv/blob/main/docs/usage.md)
