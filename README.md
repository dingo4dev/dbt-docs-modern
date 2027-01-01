# dbtv

Explore your dbt project in a searchable catalog and follow a column from its source to the models that use it. dbtv replaces dbt’s generated `index.html` and reads the same JSON files. You can keep your existing static host.

## Install and preview

Use [uv](https://docs.astral.sh/uv/getting-started/installation/) with Python 3.10 or newer. From your project directory, run these commands in the environment where dbt and your adapter work.

```sh
uv tool install dbtv
dbtv docs generate
dbtv docs serve
```

`dbtv docs generate` runs `dbt docs generate` and **replaces `target/index.html` without a backup**. If you already have `target/manifest.json`, skip generation. `dbtv docs serve` opens a local preview without modifying your files.

Already generating docs in CI? Add [`dbtv apply`](docs/usage.md#publish-an-existing-build) after generation or [download the HTML](docs/usage.md#download-the-html) directly.

## What you can do

- **Search the catalog.** Find a resource by name, column or tag. Open its documentation and inspect the SQL.
- **Explore lineage.** Filter the graph with `--select` and `--exclude`. Hover over a column to see its inputs and consumers, or click to pin the path.
- **Share a snapshot.** Choose **Save HTML** to create one file that opens offline. It contains project SQL and metadata, so share it only with authorized readers.

## Guides

- [User guide](docs/usage.md) covers commands, publishing, offline use and troubleshooting.
- [Lineage guide](docs/lineage.md) walks through selectors, column traces and SQL evidence.
- [Contributing](CONTRIBUTING.md) explains how to run, test and package dbtv.

## Credits

Built by [Stanley Law](https://github.com/dingo4dev). Inspired by [dbt-docs](https://github.com/dbt-labs/dbt-docs). See the [medallion example project](https://github.com/dingo4dev/dbt-medallion-demo).

## License

[MIT](LICENSE). Third-party notices are available under **Project files**.
