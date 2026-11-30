# KPI Widget Changelog

## 2.0.1

### Bug Fixes

- The percentages next to the bars are readable on the colored bars: they use the regular text color instead of the muted one (contrast 3.7:1 → above 4.5:1, WCAG 1.4.3).

## 2.0.0

### Breaking Changes

- Built for Cumulocity Web SDK 1024.21.x / Angular 21: needs a cockpit on 1024 or newer (part of toolkit release v1.0.0). Stay on 1.0.5 for 1023 shells.

### Bug Fixes

- The charts register their Chart.js controllers themselves, so they render on 1024 shells.
