# Energy Consumption Widget Changelog

## 0.1.1

### Bug Fixes

- The date range select has an accessible name, so screen readers announce what it changes (WCAG 4.1.2).
- Changing the range while the measurements load no longer lets the older range's answer replace the newer one: the chart always shows the range in the select, and the loading state lasts until that range has loaded.

## 0.1.0

### Breaking Changes

- Built for Cumulocity Web SDK 1024.21.x / Angular 21: needs a cockpit on 1024 or newer (part of toolkit release v1.0.0). Stay on 0.0.5 for 1023 shells.
