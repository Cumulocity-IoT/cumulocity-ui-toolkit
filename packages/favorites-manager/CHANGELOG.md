# Favorites Manager Changelog

## 3.0.0

### Breaking Changes

- Built for Cumulocity Web SDK 1025.15.x / Angular 22: needs a cockpit that shares Angular 22.3.x, such as 1025.15.10 (earlier 1025 cockpits share an older Angular, and one on Angular 22.4 or newer does not match either). Stay on 2.0.1 for 1024 shells.

## 2.0.1

### Bug Fixes

- Accessibility (WCAG 2.1 AA), found by the new axe scans and a keyboard and zoom check:
  - The Alarms column header of the favorites list no longer nests its help button inside the header button;
    the column and its alarm counts stay, the header keeps the grid's filter and sort.
  - Screen readers announce the favorite button by its label ("Add to favorites" / "Remove from favorites")
    only; the star icon is decorative.

## 2.0.0

### Breaking Changes

- Built for Cumulocity Web SDK 1024.21.x / Angular 21: needs a cockpit on 1024 or newer (part of toolkit release v1.0.0). Stay on 1.0.2 for 1023 shells.

### Bug Fixes

- The favorite star finds the device or group on 1024's nested device tabs.
- Pages without a device or group no longer raise an error; the star is simply not shown.
