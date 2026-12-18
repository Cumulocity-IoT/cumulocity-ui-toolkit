# KPI Trend Widget Changelog

## 2.0.0

### Breaking Changes

- Built for Cumulocity Web SDK 1025.15.x / Angular 22: needs a cockpit that shares Angular 22.3.x, such as 1025.15.10 (earlier 1025 cockpits share an older Angular, and one on Angular 22.4 or newer does not match either). Stay on 1.0.2 for 1024 shells.

### Bug Fixes

- **Adapts to the tile size**: nothing scrolls or is cut off in small tiles any more. In a tile two rows high the gauge sits beside label, trend and sparkline (compact: the sparkline beside the value), in a 2×2 tile only the value shows, and in three or four rows the gauge gets the sparkline's height. The gauge's unit and maximum stay on one line.

## 1.0.2

### Bug Fixes

- The current value appears as soon as it is read, without waiting for the trend history, which could take
  more than 10 seconds for long trend windows. Until the history arrives, the sparkline area shows a
  dashed "Loading trend…" placeholder.
- Devices without a latest value on the managed object show the newest stored measurement instead of no
  value until the next measurement arrives.

## 1.0.1

### Bug Fixes

- Accessibility (WCAG 2.1 AA), found by the new axe scans and a keyboard and zoom check:
  - The trend label (for example "▲ 2.4%") and a stale value are readable for people with low vision. They
    measured 3.1:1 and 2:1; they now use the platform's text-safe status and muted colors.
  - In the configuration, Esc closes a help popover and no longer closes the whole configuration. The layout
    cards show keyboard focus, and screen readers announce "Layout variant", "Icon" and "Trend direction" as
    named groups. The accent color field is announced by its visible label, and the "Higher value is
    better" checkbox has the platform's checkbox style.

## 1.0.0

### Features

- Moved into the UI Toolkit monorepo from the DER Add-on (c8y-windy-solution). The widget id stays
  `windy.kpi-trend`, so existing dashboards keep working once this plugin replaces the old one.
- Radial primary and Compact tile layouts, with a sparkline of the trend window, threshold colors
  from the data point's ranges, a stale marker and a live preview in the configuration dialog.
- The history is one aggregated series request per trend window, followed by realtime updates.

### Breaking Changes

- New package name `cumulocity-kpi-trend-widget-plugin` and context path
  `ps-iot-pkg-kpi-trend-widget-plugin`. Remove the DER Add-on's "KPI Trend Widget" plugin
  (`wnd-pkg-kpi-trend-widget-plugin`) from an application before adding this one; with both
  installed, the widget is registered twice.
