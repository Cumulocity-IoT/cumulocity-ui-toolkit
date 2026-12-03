# Operations Widget Changelog

## 0.2.1

### Bug Fixes

- The field type select of a placeholder in the configuration has an accessible name (WCAG 4.1.2).
- A button, the confirm button and the form's Send now show the operation is being created (disabled, pending) until the request is done, so a double click no longer sends the operation twice. The confirmation dialog now closes after confirming, and the form closes once the operation exists instead of right away.
- A form or confirmation closed with Esc while its operation is being created no longer closes the next form when the request finishes, and the button stays pending until then, so it cannot send the operation a second time.

## 0.2.0

### Breaking Changes

- Built for Cumulocity Web SDK 1024.21.x / Angular 21: needs a cockpit on 1024 or newer (part of toolkit release v1.0.0). Stay on 0.1.6 for 1023 shells.
