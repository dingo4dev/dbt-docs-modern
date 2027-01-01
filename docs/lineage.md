# Explore lineage

Open **Lineage** from a resource, or search for a model and press **Shift+Enter**. Use the graph to answer two questions. Which models depend on this resource? Which columns supply a particular value?

## Trace an order ID

Try this example with the Jaffle Shop files in the [dbtv repository](https://github.com/dingo4dev/dbtv). After [installing dbtv](usage.md#install-and-generate), run the following command from the repository root. The sample includes the dbt artifacts, so you don’t need a warehouse connection.

```sh
dbtv serve --target-path data
```

1. Open **Lineage**. Enter `+fct_orders` in **`--select`** and `stg_orders` in **`--exclude`**, then choose **Apply**. The graph shows five resources.
2. Expand **fct_orders** with its chevron and hover over **order_id**. Connected cards expand to show the complete path. The excluded model briefly returns in gray with an **Excluded** label.
3. Click **order_id** to pin the path. Open **Full trace** and inspect **SQL evidence** to see where `id as order_id` renames the source field.

```text
raw_orders.ID → stg_orders.order_id → fct_orders.order_id
```

Choose **Direct only** to see a single hop. **Back to graph** returns to the pin. Click a blank area of the canvas to clear the pin and highlights. The excluded model disappears again, and the graph keeps your selectors, column expansion and layout.

## Trace a column in your project

Use **View all columns** to find fields below the initial preview. Hover over a column or focus it with the keyboard to follow its inputs and downstream consumers. Pause briefly to reveal connected models outside the current selection. Only temporarily revealed exclusions appear muted. Their linked columns and paths stay highlighted.

Click, tap or press **Enter** to pin a path while you inspect other cards. Choose **Clear** or press **Escape** to clear the pin. **Full trace** isolates the connected columns from the rest of the graph.

### Read the evidence

- **Solid lines** follow SQL projections from the manifest. dbtv prefers compiled SQL when available. Open **SQL evidence** to see the expressions. In Jaffle Shop, trace `fct_orders.credit_card_amount` to see how the payment method and amount both contribute to the conditional sum.
- **Dotted lines** marked **Inferred** indicate possible matches. When a projection is unavailable, dbtv looks for an unambiguous same-name column on a direct parent. Several inferred connections can appear along a path. Check the transformation code before relying on them.
- A field marked **SQL** appears in the query but lacks matching column metadata. Missing metadata, ambiguous names and hidden resources can leave gaps in a trace.

## Select resources

Choose the scope that matches your question.

| Scope | What appears |
| --- | --- |
| **Direct** | The focused resource, its inputs and its immediate consumers. |
| **All related** | All upstream dependencies and downstream consumers of the focused resource. |
| **Full DAG** | Every visible resource, including disconnected parts of the project. |
| **Custom** | Resources matched by your selectors across the project. |

Enter expressions in **`--select`** and **`--exclude`**, then press **Enter** or **Apply**. On a small screen, open the fields with the **`--select`** button. Enter only the expression in each field. A blank selection starts with the whole project when you supply exclusions.

| Expression | Result |
| --- | --- |
| `+fct_orders` | The model and all upstream dependencies. |
| `stg_orders+` | The model and all downstream consumers. |
| `1+stg_orders+2` | One level upstream and two levels downstream. |
| `@stg_orders` | The model, all its descendants and their ancestors. |
| `stg_* tag:hourly` | Names starting with `stg_` or resources tagged `hourly`. A space combines matches. |
| `path:models/staging,tag:hourly` | Resources in this directory that also have the tag. A comma requires both conditions. |
| `source:payments`, `package:jaffle_shop`, `fqn:marts.core` | Match a source, package or qualified name respectively. |

dbtv evaluates these common dbt selectors locally, removes exclusions and applies the visibility filters. The URL preserves the expressions. An unsupported method shows an error and leaves your last valid selection intact. A valid expression with no matches shows an empty graph. **Clear selectors** restores the previous preset.

## Navigate the graph

Select a resource to inspect its connections. Choose **Open docs** to read its documentation or SQL under **Code**. Use the back arrow beside the breadcrumbs to return to the same graph position. **Focus here** changes which resource the graph follows.

| Control | Action |
| --- | --- |
| **Filters** | Choose resource types or show tests and hidden resources. Both are hidden by default. Dashed cards show test definitions. They don’t indicate whether a test passed. |
| **Resource list** | Search visible resources and jump to a card using the keyboard. |
| **Layout** | Change flow direction, choose right-angle links or group by layer. Choose **Explore layer** to list a group’s resources. |
| **Fit graph** | Bring all visible cards into view. |
| **Reset layout** | Restore automatic placement and default column expansion. |

Drag a card to reposition it or drag the background to pan. Use the wheel, pinch or zoom buttons to scale. On small screens the compact layout groups immediate neighbors. Large graphs show an overview at low zoom. Select a resource to see its full card.

### Context menus

Right-click a target or focus it and press **Shift+F10**. Press **Escape** to close the menu without changing the pin.

| Target | Available actions |
| --- | --- |
| Canvas | Clear highlights, fit or reset the graph, change zoom, toggle tests, browse resources or switch fullscreen. |
| Resource | Open documentation, focus the graph, expand or collapse columns, inspect connections, show upstream or downstream resources, or exclude the resource. |
| Column | Pin or clear lineage, open a full trace or open documentation. In a full trace, inspect SQL evidence or start from another column. |
| Layer | Explore the layer or zoom to it. |

**Show upstream** and **Show downstream** update `--select` and keep existing exclusions. **Exclude from graph** adds the resource to `--exclude`. When starting from a preset, dbtv fills in its equivalent selector so the remaining graph stays in scope.
