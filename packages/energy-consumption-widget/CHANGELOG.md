# Energy Consumption Widget Changelog

## 0.2.0

### Breaking Changes

- Built for Cumulocity Web SDK 1025.15.x / Angular 22: needs a cockpit that shares Angular 22.3.x, such as 1025.15.10 (earlier 1025 cockpits share an older Angular, and one on Angular 22.4 or newer does not match either). Stay on 0.1.0 for 1024 shells.

### Bug Fixes

- **Sharp chart, drawn every time**: the chart is drawn with ECharts as SVG instead of a Chart.js canvas, so bars, axes and labels stay sharp at any pixel density and zoom level. It also appears as soon as the data has loaded; before, it could stay empty until something else on the page changed.
- **Weekly bars on Sundays and Mondays**: on a Sunday the "Last 4 Weeks" range reached into the next week and labeled the current week backwards ("22. - 21. Jun"); on a Monday the current week's bar repeated last week's label. Both now show the four weeks up to today.
- **Adapts to the tile size**: axis labels that would overlap are left out, a short tile drops the value axis labels (the tooltip shows each value), and the tooltip can leave a small tile.

### Dependencies

- Chart.js (`ng2-charts`) replaced by `echarts` 6.1 and `ngx-echarts` 22, which the events graph widget already uses.

## 0.1.0

### Breaking Changes

- Built for Cumulocity Web SDK 1024.21.x / Angular 21: needs a cockpit on 1024 or newer (part of toolkit release v1.0.0). Stay on 0.0.5 for 1023 shells.
