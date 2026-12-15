# Smart Views Plugin Changelog

## 0.3.0

### Breaking Changes

- Built for Cumulocity Web SDK 1025.15.x / Angular 22: needs a cockpit that shares Angular 22.3.x, such as 1025.15.10 (earlier 1025 cockpits share an older Angular, and one on Angular 22.4 or newer does not match either). Stay on 0.2.0 for 1024 shells.

### Features

- A smart view loads with one request less while no filter or search is active: its data source is now the shared inventory grid data source, which skips the separate total count then.

## 0.2.0

### Features

- The navigator updates as soon as a smart view is created, renamed or deleted — no page reload needed
- Error and confirmation messages are translatable

### Bug Fixes

- Searching or filtering a smart view no longer drops the view's own query: results stay limited to the view's assets (a stored query without outer parentheses was previously ignored entirely)
- The smart view page shows a clear message for an ID that is not a smart view configuration instead of an empty title
- Editing a smart view keeps its stored (possibly hand-written) query unless the asset definition changes, and cannot save `type eq ''` while definitions are still loading.
- Quotes in asset definition names are escaped in the query.
- CSV export: header cells are escaped, repeated headers are numbered instead of dropping columns, cells that would run as spreadsheet formulas are neutralised, and Excel reads umlauts (UTF-8 byte order mark).
- Switching smart views or asset definitions quickly shows the latest selection, and one failed load no longer stops the navigator from updating.

### Dependencies

- Runs on Cumulocity Web SDK 1024.21.x / Angular 21 (deployed with the explicit context path `cumulocity-smart-views-plugin`)

## 0.1.0

- Initial release: smart view pages per configuration, configuration page under Settings (create, edit, delete, DTM-derived columns) and CSV export
