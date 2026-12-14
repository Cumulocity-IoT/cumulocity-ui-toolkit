# KPI Widget Changelog

## 3.0.0

### Breaking Changes

- Built for Cumulocity Web SDK 1025.15.x / Angular 22: needs a cockpit that shares Angular 22.3.x, such as 1025.15.10 (earlier 1025 cockpits share an older Angular, and one on Angular 22.4 or newer does not match either). Stay on 2.0.0 for 1024 shells.

### Dependencies

- `ng2-charts` 9 → 11, the release for Angular 22.

## 2.0.0

### Breaking Changes

- Built for Cumulocity Web SDK 1024.21.x / Angular 21: needs a cockpit on 1024 or newer (part of toolkit release v1.0.0). Stay on 1.0.5 for 1023 shells.

### Bug Fixes

- The charts register their Chart.js controllers themselves, so they render on 1024 shells.
