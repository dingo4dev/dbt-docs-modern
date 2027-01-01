# dbtv

Explore your dbt project in a searchable catalog and follow a column from its source to the models that use it. dbtv replaces dbt’s generated `index.html` and reads the same JSON files. You can keep your existing static host.

**[Try the live demo](https://nexquro.github.io/dbtv-demo/)** to explore Jaffle Shop without installing dbt or connecting to a warehouse.

## Install and preview

Use [uv](https://docs.astral.sh/uv/getting-started/installation/) with Python 3.10 or newer. From your project directory, run these commands in the environment where dbt and your adapter work.

```sh
uv tool install dbtv
dbtv docs generate
dbtv docs serve
```

`dbtv docs generate` runs `dbt docs generate` and **replaces `target/index.html` without a backup**. If you already have `target/manifest.json`, skip generation. `dbtv docs serve` opens a local preview without modifying your files.

Already generating docs in CI? Add [`dbtv apply`](docs/usage.md#publish-an-existing-build) after generation or [download the HTML](docs/usage.md#download-the-html) directly.

## Search the catalog

Find a resource by name, column or tag, then open its documentation and inspect the SQL. In the Jaffle Shop sample, searching for `orders` brings up `fct_orders` alongside related models, metrics and sources.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/catalog-dark.png">
  <img alt="Jaffle Shop catalog with the project tree and ten results for orders, including the starred fct_orders and stg_orders models." src="docs/screenshots/catalog-light.png">
</picture>

## Trace column lineage

Filter the graph with `--select` and `--exclude`. Hover over a column to see its inputs and downstream consumers, or click to pin the path.

In the [live orders graph](https://nexquro.github.io/dbtv-demo/#lineage?focus=model.jaffle_shop.fct_orders), expand `fct_orders` if needed and select `order_id`. [Follow the trace](docs/lineage.md#trace-an-order-id) to see where `ID` becomes `order_id`.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/column-lineage-dark.png">
  <img alt="Pinned column lineage from raw_orders.ID through stg_orders.order_id to fct_orders.order_id, with the separate payments branch still visible." src="docs/screenshots/column-lineage-light.png">
</picture>

## Share a snapshot

Choose **Save HTML** to create one file that opens offline. It contains project SQL and metadata, so share it only with authorized readers.

## Guides

- [User guide](docs/usage.md) covers commands, publishing, offline use and troubleshooting.
- [Lineage guide](docs/lineage.md) walks through selectors, column traces and SQL evidence.
- [Contributing](CONTRIBUTING.md) explains how to run, test and package dbtv.

## Credits

Built by [Stanley Law](https://github.com/dingo4dev). Inspired by [dbt-docs](https://github.com/dbt-labs/dbt-docs). See the [medallion example project](https://github.com/dingo4dev/dbt-medallion-demo).

## License

[MIT](LICENSE). Third-party notices are available under **Project files**.
