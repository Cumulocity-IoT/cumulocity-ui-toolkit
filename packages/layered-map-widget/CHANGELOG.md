# Layered Map Widget Changelog

## 8.0.1

### Bug Fixes

- Map markers are named after their device, and the icon-only center picker in the configuration has a name, so screen readers no longer announce unnamed buttons (WCAG 4.1.2).
- A marker takes over its device's new name when the device is renamed: with the next position update, an inventory layer's polling tick, or when its layer is shown again. Names come from the inventory only: an alarm's or event's source name may be the one stored when it was raised. Before, its tooltip and accessible name kept the old one until the widget was reloaded. Each layer keeps only its own devices' names, so closing one widget no longer drops names another widget still shows.
- Markers of alarm layers are colored by their highest active alarm, as documented; an inline white color hid the severity color, so every marker was white. A device without an active alarm keeps the layer's color.
- A device on an alarm layer whose first position arrives through realtime or position polling is flagged with its alarm severity right away.

## 8.0.0

### Breaking Changes

- Built for Cumulocity Web SDK 1024.21.x / Angular 21: needs a cockpit on 1024 or newer (part of toolkit release v1.0.0). Stay on 7.0.1 for 1023 shells.

### Bug Fixes

- The map redraws after the widget is resized (drag, size preset, fullscreen); on 1024 dashboards it kept its old size with grey, untiled areas.

## 7.0.0 — 2026-06-23

### Features

- **DTM asset layer**: Added a new "Assets" layer type that lists all DTM asset types in a dropdown. Selecting an asset type prefills a regular, fully customizable inventory query (`type eq '<assetType>'`) and polls managed objects of that type.
  - The option is only shown when the Digital Twin Manager (`dtm`) microservice is installed in the tenant.
  - The chosen asset type is persisted on the layer config (`QueryLayerConfig.assetType`) so the picker is restored on edit; switching the query tab away from Inventory clears the asset origin.
- **Query visualization in view mode**: The collapsed layer view now renders the layer's query with the shared `ps-query-display` component (tokenized, color-coded rail with a raw-string toggle) instead of raw JSON.
- **Viewport-scoped position polling**: Position polling is now restricted to the current map viewport (bounding box) and re-evaluated each tick, so off-screen movers are not fetched.
- **Position polling info note**: Added guidance in the configuration panel recommending position polling stays disabled for stationary devices.
- **Popover: latest values**: New popover-config toggle to display the device's latest measurement values (`c8y_LatestMeasurements` fragment; requires the tenant "latest value" feature).
- **Popover: asset properties**: New popover-config section (asset layers only) to display asset properties. The asset type's defined properties (from the DTM asset definition) are suggested; property paths can also be added manually.

### Changes

- Position polling is now **disabled by default**; enable it only when devices actually move.
- On zoom-out/pan that reveals previously unloaded area, a full (non-delta) resync of the new viewport runs (debounced `moveend`, gated on `LatLngBounds.contains`). Zooming in is skipped. Position polling remains a single shared global poll (see `AGENTS.md` for rationale).

### Fixes

- **Popup memory/CD leak**: Marker popup components created per marker are now destroyed and detached from the `ApplicationRef` change-detection loop when their marker is removed (polling delta, position cleared) and when the widget is torn down (`PopUpService.destroyPopup`, `LayerService.tearDown`). Previously they were never freed and kept running change detection.
- **Stale marker on position removal**: When a device loses its `c8y_Position`, its marker is now removed from the map (previously only the cache entry was deleted, leaving the marker visible).
- **Popup layout**: Added a loading indicator while the device loads, truncate long device names, cap popup width (`maxWidth`/`autoPan`), and wrap action buttons instead of overflowing.
