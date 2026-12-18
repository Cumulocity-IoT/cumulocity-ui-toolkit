# Shared Changelog

## Unreleased — 2026-06-23

### Breaking Changes

- Peer dependencies are Angular 22 and Cumulocity Web SDK 1025.15.10. `DomService.appendComponentToBody` creates the component with `createComponent()`, since Angular 22 removed `ComponentFactoryResolver`; its behavior is unchanged.
- **`provideModalServices()`** (`~helpers/modal-providers`): a plugin's own `BsModalService` for its provider array. Without it, ngx-bootstrap 22 creates a plugin's modals in the shell's injector, where the plugin's services are missing (`NG0201`).

### Features

- **`ApplicationAvailabilityService`**: New shared service to check (and cache) whether an application/microservice is installed in the current tenant, matched by name or context path. Use it to gate features that depend on an optional microservice.
- **`DtmService`**: New thin client for the Digital Twin Manager microservice (`service/dtm`), extending `MicroserviceService`. Exposes `getAssetTypes()` (asset definitions) and `getAssetTypeProperties(identifier)` (properties from an asset definition's JSON schema); structured to grow additional DTM endpoints. See https://cumulocity.com/api/dtm/.
- **`PSQueryDisplayComponent` (`ps-query-display`)**: New standalone component that visualizes a Cumulocity inventory query string as a tokenized, color-coded clause rail with a raw-string toggle. Ships with its `Tokenizer` helper.

### Changes

- Exported `ApplicationAvailabilityService`, `DtmService`, and `PSQueryDisplayComponent` from the package entry point (`src/index.ts`).

### Fixes

- N/A
- `CsvExportService`: escapes header cells, neutralises cells a spreadsheet would run as formulas (`=`, `+`, `-`, `@`), writes dates as ISO timestamps, adds a UTF-8 byte order mark for Excel, and revokes the download URL only after the click.
- `ImageUploadComponent` resets its drop area without `@ts-ignore`.
- Removed an unused copy of the reverse query helper (`helpers/reverse-queries-util`); the exported one lives in `components/query-display`.
