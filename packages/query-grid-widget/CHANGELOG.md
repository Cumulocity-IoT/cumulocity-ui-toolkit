# Query Grid Widget Changelog

## 1.0.0

### Features

- New widget "Query grid": devices and assets from one inventory query, optionally limited to
  the children or descendants of the widget's asset, with filtering, sorting and paging on the
  server and per-user column settings.
- Display types text, number, date, badge, progress bar, template, icon, link and computed
  property; filter types for presence, values, a select list, number and date ranges, text and
  yes/no. Each type has its own settings in the widget configuration.
- Plugins add their own display and filter types with `hookQueryGridColumnType` and
  `hookQueryGridFilterType`; a type returns a display model or a query tree, never HTML or a
  query string.
- Built for Cumulocity Web SDK 1025.15.x / Angular 22: needs a cockpit that shares Angular 22.3.x, such as 1025.15.10.
