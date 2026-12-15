# Query Grid Widget

A dashboard list of devices and assets, selected by one inventory query. Every column shows a
property the way it reads best (text, number, date, badge, progress bar, icon, link, a template
combining several properties, or a computed property), and most columns get a filter. Filters,
sorting and paging run on the server, as one inventory query, so they cover all rows and not
only the visible page.

It fills the gaps of the platform's Asset Table widget: own cell renderers, own filter types
(select, number range, date range, …) and an extension API for both. It needs no preview flag,
no Digital Twin Manager and no asset hierarchy: a query such as `type eq 'c8y_Pump'` is enough.

## Features

- Rows from an inventory query, built with the query builder (or typed as a query); with an
  asset selected for the widget, optionally only its children or all its descendants
- Per column: property path (also nested, e.g. `c8y_Battery.level`), header, display type and
  its settings, sorting, free-text search, filter type and its settings
- Columns from the platform's property selector ("Add columns from properties")
- Filters, sorting and paging on the server; users change column order, visibility, sorting
  and filters for themselves (kept per user and widget)
- Values are only ever shown as text: neither a property value nor a configuration can inject
  markup, and links lead to pages of the application only
- Texts are translatable (`gettext`); a German translation is not included yet

## Configuration

**Rows**

| Setting | Description |
| --- | --- |
| Query | The inventory query that selects the rows. Column filters are always ANDed with it, so they narrow the list and never widen it. |
| With an asset selected, list | Ignore the asset, its direct children, or all its descendants |
| Rows per page | 25, 50 or 100 (the page sizes of the platform's data grid) |
| Reload every | Seconds between automatic reloads; 0 turns it off |
| Show a search field | Searches the columns marked *Searchable* |

**Columns**: header, property, *Display as* with the type's own settings, *Sortable*,
*Searchable*, and *Filter* with the filter's own settings.

### Display types

| Type | Settings | Shows |
| --- | --- | --- |
| Text | Text for an empty value | The value as text |
| Number | Unit, decimals | A localized number; a `{ value, unit }` fragment brings its own unit |
| Date | Short, medium or relative | A localized date and time |
| Badge | Label and color per value, color of other values | A colored label; the label always carries the text |
| Progress bar | Minimum, maximum, unit, decimals, warning and danger thresholds, which end is critical | A bar with the value beside it |
| Template | A template, e.g. `{c8y_Battery.level\|number:0} % · {c8y_Battery.status}` | Text combining several properties |
| Icon | Rules (equals, greater than, exists, …) → icon, color, label | The icon of the first matching rule |
| Link | Route (e.g. `#/device/{id}`), text template | A link to a page of the application |
| Computed property | Name of a computed property | A value of `hookComputedProperty`; display only, not sortable or filterable |

Template placeholders are `{property.path|formatter:argument}`. Formatters: `number:decimals`,
`date:short|medium|relative`, `upper`, `lower`, `default:text`, `map:{"value":"label"}`.

### Filter types

| Type | Form | Query |
| --- | --- | --- |
| Has a value | exists / is missing | `has(path)` / `not(has(path))` |
| Equals one of | comma-separated values, `*` as wildcard | `path eq 'a' or path eq 'b'` |
| Select from a list | checkboxes, from own options or the badge values of the column | `path eq …` for each checked value |
| Number range | at least, at most | `path ge … and path le …` |
| Date range | from, to | on `path.date` |
| Contains text | text | `path eq '*text*'` |
| Yes or no | yes / no | `path eq true` / `false` |

Everything the list filters or sorts on must be a property of the managed object: the
inventory query cannot filter on measurements, events or other objects. Store derived values
on the managed object (e.g. with an analytics rule or a microservice) to filter on them.

## Extending the widget

The display types and filter types are extension points. There are two ways to add one.

### Dashboard editors: no code

The built-in types are configured per column, without a deployment: badge values and colors,
icon rules, thresholds, link routes, templates with formatters, select options. A template or a
rule is data the widget interprets, never code, so editors cannot run anything in the page.

### Developers: a plugin

A plugin registers its own types with two hooks. Both take plain objects; the widget picks them
up at runtime, also from plugins installed next to it. A type that replaces a built-in one of
the same id wins over it; prefix own ids (`acme.health`).

**A display type** turns a cell's value into a *display model*. It never returns HTML: the
widget renders the model (`text`, `number`, `date`, `badge`, `progress`, `icon`, `link`, or a
`composite` of these) with its own components and checks it first (known kinds and colors,
bounded texts, links to `#/…` routes only).

```ts
import { hookQueryGridColumnType } from './query-grid-api';

export const HealthColumnProviders = [
  hookQueryGridColumnType<{ critical?: number }>({
    id: 'acme.health',
    label: 'Health score',
    // the type's settings form in the widget configuration (Formly fields)
    configFields: [
      { key: 'critical', type: 'input', props: { type: 'number', label: 'Critical below' } },
    ],
    defaultConfig: { critical: 40 },
    defaultFilterType: 'range',
    toDisplay: (value, { config }) =>
      typeof value === 'number'
        ? {
            kind: 'composite',
            separator: ' ',
            parts: [
              { kind: 'progress', percent: value, tone: value < (config.critical ?? 40) ? 'danger' : 'success' },
              { kind: 'number', value, unit: 'pts' },
            ],
          }
        : null,
  }),
];
```

The cell context also has the row (`row`), the column's path, an `injector` for services, and
`renderTemplate(template)` for the template syntax above. `toDisplay` may return a promise or an
observable for values that are loaded or computed; such columns should set `sortable: false`
and `filterable: false`, since the server cannot sort or filter on them.

**A filter type** has a form (Formly fields) and turns the form's model into a query *tree*,
never a query string:

```ts
import { hookQueryGridFilterType } from './query-grid-api';

export const RegionFilterProviders = [
  hookQueryGridFilterType<{ region?: string }>({
    id: 'acme.region',
    label: 'Region',
    formFields: () => [
      {
        key: 'region',
        type: 'select',
        props: { label: 'Region', options: [{ value: 'north', label: 'North' }, { value: 'south', label: 'South' }] },
      },
    ],
    toQuery: (model, { path }) => (model.region ? { op: 'eq', path, value: model.region } : null),
  }),
];
```

Operators: `eq`, `ne`, `gt`, `ge`, `lt`, `le` (with `path` and `value`), `has` (with `path`),
`and` / `or` (with `nodes`) and `not` (with `node`). Before a request, the widget checks every
node: only these operators, only the property paths of the grid's columns (and `<path>.date`
for dates), scalar values, at most 4 levels and 50 conditions per request. It then serializes
the tree with the Web SDK's `QueriesUtil`, which quotes and escapes the values, and ANDs it with
the base query. A filter that breaks a rule is rejected with a message in the widget.

**Where the API comes from**: `src/app/api/` of this package (`column-type.ts`,
`filter-type.ts`, `display-model.ts`, `query-node.ts`) depends only on Angular, the Web SDK and
Formly. Copy it into your plugin (above as `./query-grid-api`). The hook tokens are shared
through `Symbol.for('ps.query-grid.column-types')` / `Symbol.for('ps.query-grid.filter-types')`,
so a copy registers with the installed widget. Publishing the API as a package of its own is
planned.

## Security

A dashboard configuration can be written through the REST API, so the view checks it like any
other input (at save and at load): property paths, ids, sizes of lists and texts, the base query
(parsed, then embedded as a query object, so it cannot change the precedence of what is ANDed to
it). The unit tests and the e2e spec cover query injection, oversized filters, markup in values
and links to other origins; see `src/app/**/*.spec.ts` and `test/cypress/e2e/query-grid-widget.cy.ts`.

## Development

```bash
pnpm run dev query-grid-widget          # hot reload on the tenant mock
pnpm run test:query-grid-widget         # unit tests
pnpm run e2e:mock query-grid-widget     # e2e on the tenant mock, with axe scans
pnpm run build:query-grid-widget        # dist/cumulocity-query-grid-widget-plugin.zip
```
