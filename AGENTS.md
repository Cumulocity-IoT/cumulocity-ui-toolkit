# AGENTS.md — Cumulocity UI Toolkit

Guidance for AI agents working in this repository.

---

## Project Overview

This is a **pnpm monorepo** of Angular 22 UI plugins (widgets) for the Cumulocity IoT platform, maintained by the Cumulocity UI Guild. Each plugin is a self-contained Cumulocity package that can be built and deployed independently.

**Tech stack:** Angular 22 · TypeScript 6.0 · pnpm 10 workspaces · Karma + Jasmine (unit) · Cypress (e2e) · ESLint · ng-packagr (shared library build) · `@c8y/devkit` (plugin build) · Cumulocity Web SDK 1025.15.x

---

## Repository Layout

```
cumulocity-ui-toolkit/
├── angular.json              # Single Angular workspace – all plugins registered here
├── package.json              # Root scripts and shared dependencies
├── pnpm-workspace.yaml       # Workspace: packages/* + test/
├── .npmrc                    # shamefully-hoist=true
├── karma.conf.js             # Shared Karma config (Jasmine, Chrome, ChromeHeadlessCI)
├── eslint.config.mjs         # Shared flat ESLint config
├── tsconfig.json             # Root TypeScript config with path aliases for shared/
│
├── packages/
│   ├── shared/               # Internal library: components, pipes, services, helpers
│   │   ├── ng-package.json   # ng-packagr config (FESM2022 output)
│   │   ├── tsconfig.json
│   │   ├── tsconfig.spec.json
│   │   └── src/index.ts      # Barrel export – the public API of shared/
│   ├── energy-consumption-widget/
│   ├── events-graph-widget/  # device events as colored state bars on a timeline (echarts)
│   ├── favorites-manager/
│   ├── index-db-cache/
│   ├── kpi-trend-widget/     # one measurement as gauge or tile with a trend sparkline (from the DER Add-on)
│   ├── kpi-widget/
│   ├── layered-map-widget/
│   ├── navigation-and-search/ # asset tree explorer drawer + global asset search (⌘K)
│   ├── operations-widget/
│   ├── release-notes/
│   ├── reminder/
│   ├── smart-views/
│   └── tenant-option-management/
│
├── test/                     # Cypress e2e suite (own pnpm workspace)
│   ├── cypress/e2e/          # One spec file per plugin
│   ├── config/               # Per-plugin Cypress configs + base.config.ts
│   └── tsconfig.json         # resolveJsonModule + skipLibCheck enabled
│
└── tools/                    # Node.js build utilities
    ├── generate-scripts.mts  # Auto-generates package.json scripts from angular.json (ESM TS)
    ├── generate-assets.js    # Generates typed assets.ts barrel from asset folders
    ├── convert-locales.js    # Converts locale .po files
    ├── postbuild.js          # Post-build orchestration
    └── build-rename.js       # Renames ZIP archives to include version number
```

---

## Common Commands

All commands run from the **repository root** unless noted.

| Purpose | Command |
|---|---|
| Install dependencies | `pnpm install` |
| Build all plugins | `pnpm run build` |
| Build a single plugin | `pnpm run build:<name>` (e.g. `build:kpi-widget`) |
| Serve a plugin locally | `pnpm run serve:<name>` (requires `C8Y_BASEURL` + `C8Y_SHELL_TARGET` env vars) |
| Develop on the tenant mock with hot reload | `pnpm run dev` (all plugins) or `pnpm run dev <folder> …`; open the printed URL (router on `DEV_PORT`, default 4200; mock on `DEV_MOCK_PORT`, default 8111). `tools/dev.mts` runs `c8y-ui dev --apps` of the ui-sdk; each plugin's `vite.config.ts` is `c8yVite({ config })` — no local Vite configuration beyond that. Dev only: builds and e2e stay on the devkit. |
| Run all unit tests | `pnpm test` |
| Run unit tests for one plugin (CI) | `pnpm run test:<name>` (e.g. `test:favorites-manager`) |
| Run unit tests for one plugin (watch) | `pnpm run test:watch:<name>` |
| Lint | `pnpm run lint` |
| Lint with auto-fix | `pnpm run lint:fix` |
| Run Cypress e2e (all) | `pnpm run e2e:run` |
| Run Cypress e2e on the tenant mock (one plugin) | `pnpm run e2e:mock <name>` |
| Run Cypress e2e on a real tenant (one plugin) | `pnpm run e2e:run:<name>` |
| Open Cypress UI | `pnpm run e2e:open` |
| Regenerate package.json scripts | `pnpm run generate:scripts` |
| Clean dist/ | `pnpm run clean` |

---

## Adding or Modifying a Plugin

1. **Register in `angular.json`** — Add an entry under `"projects"` following the existing pattern (`plugin.<name>`). Include a `test` architect target using `@angular/build:karma`, pointing to `karma.conf.js` and the package's `tsconfig.spec.json`.
2. **Run `pnpm run generate:scripts`** — Auto-generates `build:<name>`, `serve:<name>`, `test:<name>`, and `test:watch:<name>` entries in the root `package.json`. Do **not** hand-edit the generated section (keyed by the `--generated----------` marker).
3. **Add `tsconfig.spec.json`** — Copy from an existing plugin. Extends root `tsconfig.json`; sets `"types": ["jasmine", "node"]`.
4. **Import from shared** — Use the path aliases (`~services/*`, `~helpers/*`, etc.) defined in the root `tsconfig.json`. Never use relative paths that cross package boundaries.
5. **Assets** — Place static assets in `packages/<plugin>/public/` and register that directory in the plugin's `assets` array in `angular.json`. Asset paths there are **workspace-root relative**, so they must include the `packages/<plugin>/` prefix. Assets imported from TypeScript (e.g. `assets/preview.png` via a generated `assets.ts` barrel) are bundled by the build and need no `angular.json` entry — run `pnpm run generate:assets` to regenerate that barrel.

---

## Shared Library (`packages/shared`)

- The public API is defined entirely in `src/index.ts`.
- Built with **ng-packagr** (`ng build shared`). Output goes to `packages/shared/dist/` (FESM2022 format).
- When adding new exports, always add them to `src/index.ts`.
- Unit tests inside `shared/` use Karma + Jasmine via the `shared` Angular project in `angular.json`.

---

## Unit Testing (Karma + Jasmine)

- Test framework: **Jasmine**. Test runner: **Karma** via `@angular/build:karma`.
- Test files: `**/*.spec.ts` inside `packages/`.
- The root `karma.conf.js` is shared by all projects.
- Each package has a `tsconfig.spec.json` with `"types": ["jasmine", "node"]`.
- All 14 Angular projects in `angular.json` (`shared` + 13 plugins) have a `test` architect target.
- Run a single project: `pnpm exec ng test <project> --watch=false --browsers=ChromeHeadlessCI`
- `ChromeHeadlessCI` custom launcher (defined in `karma.conf.js`) adds `--no-sandbox --disable-gpu --disable-dev-shm-usage` — required in CI.
- Test helper for creating Jasmine spies: `packages/shared/src/helpers/auto-mock.helper.ts`.
- There is **no Jest** in this repository. Do not add `jest`, `jest-preset-angular`, or any `jest.*` config files.

---

## E2E Testing (Cypress)

- **When writing, fixing, or verifying e2e tests, follow the project skill `.claude/skills/write-e2e-cumulocity-cypress-test/SKILL.md`** — it defines the mandatory workflow (preflight → discover → write → verify-in-a-loop → finish). A test is not done until it has passed a headless run.
- Detailed suite documentation lives in **`test/AGENTS.md`** (support library, factories, intercepts, page objects, selectors, cleanup pattern). Read it before writing any spec.
- Located in `test/` (separate pnpm workspace — run `pnpm install` inside `test/` if needed).
- One spec file per plugin: `test/cypress/e2e/<plugin-name>.cy.ts`.
- Per-plugin configs in `test/config/<plugin-name>.config.ts` import `cumulocity.config.ts` from the plugin and derive the Module Federation remotes (exposed to specs as `C8Y_REMOTES`, with the shell as `C8Y_SHELL`) from the plugin's runtime config. All delegate to `test/config/base.config.ts`.
- Generic helpers come from `@cumulocity-iot/ui-sdk`: `cy.visitApp` and the dashboard page objects (`@cumulocity-iot/ui-sdk/cypress`), data factories (`@cumulocity-iot/ui-sdk/factories`). `test/cypress/support/` keeps only repo-specific bits (`cy.createDevice`, an asset-navigator intercept). `cypress-terminal-report` is installed — failed runs print the full request trace.
- **Accessibility:** every new or changed widget, widget configuration, view or form gets an axe-core test (WCAG 2.1 AA) in its plugin's spec, via `checkA11y(selector)` from `test/cypress/support/a11y.ts`, as the ui-sdk skill `checking-accessibility` asks. Details in `test/AGENTS.md` → Accessibility scans.
- `test/tsconfig.json` has `resolveJsonModule: true` and `skipLibCheck: true`.
- **Default: the tenant mock.** `pnpm run e2e:mock <plugin>` runs the suite against the `@cumulocity-iot/ui-sdk` mock — windy-dev world (pulled at runtime into the git-ignored `test/mock/windy-dev.json` via go-c8y-cli) plus the cockpit release of the workspace's current Web SDK version, picked up from the root `package.json` automatically. CI (`e2e-test.yml`) runs this for every plugin a pull request can affect: its package, its config or specs (matched through the config's spec patterns), and every plugin for a change to `packages/shared` or to other files under `test/`. `shell-compat.yml` runs it daily for every plugin inside the latest cockpit CD release (`E2E_SHELL_VERSION`) and opens a `shell-compat` issue when it fails. Details in `test/AGENTS.md` → Running Tests.
- Against a real tenant: requires a live Cumulocity tenant plus the plugin served locally (`pnpm run serve:<plugin>`). Environment comes from a **`.env` file at the repository root**, loaded by `base.config.ts` via `dotenv`. Keys (the config file is the authority on the mapping): required `C8Y_USERNAME`, `C8Y_PASSWORD`, `C8Y_TENANT`; optional `C8Y_CYPRESS_URL` (dev-server URL, default `http://localhost:9001/`, exposed to specs as `C8Y_BASEURL`) and `C8Y_SHELL_TARGET` (default `cockpit`). `C8Y_TOKEN` is populated automatically via `oauthLogin` at startup.

---

## Code Conventions

- **Angular version:** `^22.x`. Do not use APIs from later Angular versions.
- **Standalone components only:** All components and pipes are `standalone: true`. There are **no NgModules** in plugin code.
- **Provider arrays replace NgModules:** Plugin entrypoints export named provider arrays (e.g. `EnergyConsumptionWidgetPluginProviders`). Deprecated `*Module` aliases may be kept for backward compatibility but must alias the provider array, not a real NgModule class.
- **`cumulocity.config.ts`:** `exports[].module` and `remotes` entries must reference the provider array name. `exports[].path` must point to the file that exports it.
- **Widget hooks:** Use `hookWidget` with `loadComponent` / `loadConfigComponent` (lazy). Never use the static `component` / `configComponent` fields on widget definitions.
- **Route hooks:** Use `hookRoute` with `loadComponent` (lazy). A plugin may export only a `hookRoute` provider array (no `hookWidget`) when it registers a standalone page rather than a dashboard widget.
- **Multiple plugins per package:** A single `cumulocity.config.ts` can declare multiple `exports` entries (each with its own `module` name) and list all of them in `remotes`. Each export maps to a separate named provider array in `src/app/index.ts`. Example: `packages/smart-views` exports both `SmartViewsPluginProviders` (device route) and `SmartViewsConfigurationPluginProviders` (navigator entry + configuration route).
- **Navigator + route pair:** When registering a navigator menu entry, always pair `hookNavigator(new NavigatorNode({ path, label, icon }))` with a matching `hookRoute({ path, loadComponent })` using the same `path` string. Both can live in the same provider array.
- **Modals:** a provider array whose components open ngx-bootstrap modals (`BsModalService.show`) includes `...provideModalServices()` from `~helpers/modal-providers`. Since Web SDK 1025, `BsModalService` is provided in `root` (the shell) and creates modals there, where the plugin's own services are missing (`NG0201`); the helper gives the plugin its own instance, as `ModalModule.forRoot()` in `CoreModule` did up to 1024. The shell creates one injector per exported provider array, so each array that opens modals needs it.
- **Drawer / action hooks:** `hookDrawer` and `hookAction` accept only a static `component` reference — SDK types have no lazy option. This is correct and expected.
- **`gettext` import:** Always import from `@c8y/ngx-components/gettext`, never from the main `@c8y/ngx-components` barrel.
- **Locale imports in `bootstrap.ts`:** The `./locales/de.po` import must appear after `@angular/compiler` and before other Angular imports.
- **Dependency injection:** Prefer `inject()` over constructor injection in new code.
- **Constructor side-effects:** Never perform async work or call services in a constructor. Use `ngOnInit()`.
- **Template control flow:** Always use Angular's built-in control flow syntax (`@if`, `@else if`, `@else`, `@for`, `@switch`). Never use the legacy structural directives `*ngIf`, `*ngFor`, `*ngSwitch`, or bare `<ng-container *ngIf=…>` wrappers. `CommonModule` must not be imported solely to enable those directives.
- **Style:** LESS (`.less`) for component styles.
- **Linting:** Flat ESLint config (`eslint.config.mjs`) covers TypeScript and Angular templates, `.html` files and inline `template:` blocks, including angular-eslint's accessibility rules (errors). Templates on the baseline list there report them as warnings; fix one, then remove it from the list. Never add a file to the list.
- **No cross-package relative imports** — always use the path aliases, never `../../shared/src/...`.
- **Cumulocity SDK version:** Pinned at `1025.15.x` for all `@c8y/*` packages. Do not bump packages independently; they must be updated together. Migrate with the ui-sdk's `c8y-ui migrate report | reference | bump` (skill `migrating-apps`): `bump` updates `test/c8y-ui.json` → `version` (the shells of the e2e mock) together with `test/package.json`; set the root and `packages/shared` `@c8y/*` versions to the same exact version.
- **Barrel files:** Each feature area should have an `index.ts` that re-exports its public surface.
- **No `console.warn` / `console.log` in production code.**
- **Type-only imports and exports use `type`:** `import { type IManagedObject, InventoryService } from '@c8y/client'`, `import type { Foo } from './foo'`, `export type { Bar }`. Per-file compilers — a Vite + OXC dev server, esbuild — cannot see that a name is only a type: a re-exported interface or a missing export breaks the module at runtime (`does not provide an export named …`) while `ng build` still passes. Enforced by `verbatimModuleSyntax` in the root `tsconfig.json` and the ESLint rules `@typescript-eslint/consistent-type-imports` / `consistent-type-exports` (autofixable: `pnpm run lint:fix`).
  - **Exception — classes Angular injects through a constructor** must stay value imports (`NG2003: No suitable injection token` otherwise), and ESLint would mark them type-only. Use `inject(SomeService)` instead of constructor parameters (also when passing to `super(...)`): then the class is a value and both checks agree.
  - **No `const enum` values from libraries.** `@c8y/*` declares some enums as `declare const enum` (e.g. `ColumnDataType`) and does not export them at runtime — `ColumnDataType.TextShort` is `undefined` in the Vite dev server. Import the enum as a type and use the literal: `dataType: 'text-short' as ColumnDataType`.

---

## Script Generation

The `tools/generate-scripts.mts` file is an **ESM TypeScript** script (`.mts` extension — run with `node --experimental-strip-types`). It reads all projects from `angular.json` and regenerates the `build:*`, `serve:*`, `test:*`, and `test:watch:*` entries in `package.json`. The source of truth for which projects get test scripts is whether the project has a `@angular/build:karma` test target in `angular.json`.

The root `test` script (which chains all 14 suites sequentially) is also regenerated. Do **not** hand-edit anything after the `--generated----------` marker in `package.json`. CI verifies this: a change to root configuration re-runs `generate:scripts` and fails if `package.json` is stale.

---

## Build Artifacts

- Output: a ZIP archive per plugin in `dist/` (e.g. `dist/cumulocity-kpi-widget-plugin.zip`).
- Post-build, `tools/postbuild.js` renames the generated ZIP to include the version from the plugin's `package.json` (e.g. `dist/cumulocity-kpi-widget-plugin_1.0.4.zip`).
- The `clean` script removes the entire `dist/` directory before each build.

---

## Changelogs

Changelogs are **mandatory**: every change that a user, deployer or contributor would notice is documented in the same PR that makes it.

- **Per plugin:** `packages/<plugin>/CHANGELOG.md` (`# <Plugin name> Changelog`). Create it if the plugin has none yet.
  - One `## <version>` heading per release; the version matches the plugin's `package.json` `version`. Bumping the version and adding its changelog section go together.
  - Group entries under `### Features`, `### Bug Fixes`, `### Breaking Changes`, `### Dependencies` (only the groups that apply), one bullet per change, written for the reader of the release — what changed and why it matters, not which files moved.
  - **Keep entries brief**: one or two sentences per bullet, the user-visible effect first. Details belong in the PR, the code or the README, not in the changelog.
- **Repository-wide:** the root `CHANGELOG.md` (`## YYYY.MM.DD` headings) for changes that are not tied to one plugin: shared library, build tooling, CI workflows, test infrastructure, Web SDK / Angular upgrades.
- A change that touches several plugins (e.g. a Web SDK bump) gets a root entry **and** an entry in each affected plugin's changelog.
- Pure refactors without behavioral effect, test-only changes inside one plugin, and docs typo fixes need no entry.

---

## Dependency Audit

CI runs `pnpm audit --audit-level high` before every build and test job, ahead of `pnpm install`: the audit reads only the lockfile, so a vulnerable package is never downloaded or run. Any unignored high or critical advisory fails the PR.

- **A patched release exists** → force it with an entry in `pnpm.overrides` (`package.json`), scoped to the major (e.g. `"undici@7": "^7.30.1"`). Never ignore a fixable advisory.
- **No patched release** → add the GHSA id to `pnpm.auditConfig.ignoreGhsas` (`package.json`) **and** a row to the table below. pnpm 10.6 reads `auditConfig` only from `package.json`, which cannot hold comments, so this table is the justification.
- Re-check every row when the Web SDK or Cypress is bumped, and remove entries that have become fixable.

| GHSA | Package | Why it is accepted |
|---|---|---|
| GHSA-4w4v-5hc9-xrr2 | `angular@1.8.3` (AngularJS) | End of life, no fix (ReDoS). Shipped by `@c8y/ng1-modules`, the Web SDK's AngularJS layer; goes away only when Cumulocity drops AngularJS. |
| GHSA-7x27-g8rg-x87w | `angular@1.8.3` (AngularJS) | End of life, no fix (XSS). Same source as above. |
| GHSA-jmr9-qjv8-65gv | `extract-zip@2.0.1` | No fix (symlink path traversal). Cypress only, unpacks its own binary; dev/test, not shipped. |
| GHSA-7pqw-9j4j-h8q3 | `extract-zip@2.0.1` | No fix (arbitrary file write via symlinks). Same source as above. |
| GHSA-ch52-4w7c-c8xp | `http-cache-semantics@4.2.0` | No fix (cross-user cache disclosure). Via `make-fetch-happen` in the npm/Angular CLI tooling; build only, not bundled. |

Overrides that are not security fixes (same reason: `package.json` cannot hold comments):

| Override | Why |
|---|---|
| `"@angular/animations"`, `cdk`, `common`, `compiler`, `compiler-cli`, `core`, `forms`, `platform-browser`, `platform-browser-dynamic`, `router`, `upgrade`: `"22.3.0"` | The Angular version of the cockpit the plugins target (1025.15.10; the shell's `remoteEntry.js` lists what it shares). Module federation shares these as singletons and requires `~<installed version>`: a newer patch than the shell's (`^22.3.0` resolves to 22.3.3) makes every plugin load its own Angular next to the shell's, and its injections fail with `NG0201`. Set them to the shell's Angular version with every Web SDK bump. |
| `"@emnapi/core"@2.0.0-alpha.6": "2.0.0-beta.3"`, `"@emnapi/runtime@2.0.0-alpha.6": "2.0.0-beta.3"` | The WebAssembly build of `oxc-parser` inside `@angular/build` 22 pins `@emnapi` 2.0.0-alpha.6, which its own `@napi-rs/wasm-runtime` does not accept as a peer, so the strict peer check fails the install. Taken from the Web SDK 1025 app template; drop it once `oxc-parser` pins a version its wasm runtime accepts. |

Security overrides pinned to an exact version instead of `^`, so a freshly published release is not pulled in before it had time to be vetted (supply-chain risk). Each pin is temporary: once the date in the last column has passed, switch it back to the `^` range and run `pnpm install`.

| Override | Why exact | Back to `^` after |
|---|---|---|
| `"systeminformation@5": "5.33.16"` | GHSA-3f7j-7jwc-fxfj (high, via Cypress). `^5.33.16` resolved to 5.33.19, published 2026-10-30, the day of the fix; 5.33.16 is the first patched release. | 2026-11-13 → `"^5.33.16"` |
| `"joi@18": "18.3.1"` | GHSA-4528-x5fx-h6hg (high, via `wait-on`). `^18.3.1` resolved to 18.3.2, published 2026-11-04; 18.3.1 is the first patched release. | 2026-11-18 → `"^18.3.1"` |
| `"cross-spawn@6": "6.0.8"`, `"cross-spawn@7": "7.1.1"` | GHSA-ghv9-86vm-4v8m (critical), fixed in 6.0.7 / 7.1.0, and GHSA-w3gc-668g-rf8f (high, command injection on Windows), fixed in 6.0.8 / 7.1.1, via ESLint, `npm-run-all`, `from-env`. All four releases were published 2026-11-28; the ranges would resolve to 6.0.10 / 7.1.2 of 2026-11-29. | 2026-12-13 → `"^6.0.8"`, `"^7.1.1"` |
| `"tar@7": "8.0.2"` | 16 high advisories (e.g. GHSA-7c32-79xj-j3jp, GHSA-72fp-85cc-g945), fixed only in tar 8. A major bump under `node-gyp` and `pacote` (npm / Angular CLI tooling, not bundled); install, lint, unit tests, build and e2e pass with it. 8.0.2 fixes all of them; `^8.0.2` would resolve to 8.0.5 of 2026-12-02. | 2026-12-16 → `"^8.0.2"` |
| `"websocket-driver@0": "0.8.3"` | GHSA-v36f-rjg3-3v46 (critical) and four high advisories fixed in 0.8.1, GHSA-j7r2-xppq-m353 (high, memory exhaustion) fixed in 0.8.2, and GHSA-mxfr-rg9v-vp3c / GHSA-pgmr-8h6h-x8vv (high, server crash and memory exhaustion) fixed in 0.8.3, via `sockjs` / `faye-websocket` in the dev server (0.x: a breaking range). 0.8.3 is the latest release, published 2026-12-01. | 2026-12-15 → `"^0.8.3"` |
| `"dompurify@3": "3.5.0"` | GHSA-hrxw-jjj6-2g2j (high, `SAFE_FOR_TEMPLATES` bypass), via `@c8y/ngx-components`, `@c8y/ng1-modules` and `monaco-editor`. First patched release; `^3.5.0` would resolve to 3.5.1 of 2026-12-02. | 2026-12-16 → `"^3.5.0"` |
| `"vite@8": "8.3.8"` | GHSA-p4f5-76q4-ffq7 (critical, remote code execution through a network-exposed dev server), fixed in 8.3.7, via the Vite dev server (`pnpm run dev`, `@module-federation/vite`, `@oxc-angular/vite`). 8.3.8 is the newest 8.3 release and the one `@angular/build` 22 uses; `^8.3.8` would resolve to 8.4.4 of 2026-12-15. | 2026-12-22 → `"^8.3.8"` |
| `"ws@8": "8.23.0"` | GHSA-37g9-w4hg-h9qr (high, via the dev server, module federation, `cumulocity-cypress`). First patched release; `^8.23.0` resolved to 8.23.1 of 2026-11-27. | 2026-12-11 → `"^8.23.0"` |

Peer ranges relaxed in `pnpm.peerDependencyRules.allowedVersions` (`strict-peer-dependencies=true` fails any non-frozen install otherwise):

| Rule | Why |
|---|---|
| `"@module-federation/vite>vite": "8"` | The Vite dev server (`pnpm run dev`) runs on Vite 8; `@module-federation/vite` declares a narrower range. |
| `"@cumulocity-iot/ui-sdk>cypress": "15"` | The ui-sdk declares Cypress `^14.5.4`; the suite runs on Cypress 15 and passes. Drop it once the ui-sdk accepts 15. |
| `"cumulocity-cypress>cypress": "15"` | `cumulocity-cypress` declares Cypress `<15.0.0`; same as above. |

`test/package.json` lists `@babel/core` 7 as a devDependency although no spec imports it: Angular 22's build tooling brings Babel 8, which the hoisted layout would otherwise hand to the Babel 7 plugin inside `cumulocity-cypress` → `@cypress/grep` → `find-test-names` (peer `@babel/core@^7`). Drop it once `find-test-names` accepts Babel 8.

---

## MCP Servers

### `c8y-web-sdk-knowledge` — use FIRST for all Cumulocity development

A local knowledge-graph MCP server over the Cumulocity Web SDK source. **For any development task that touches Cumulocity APIs — `@c8y/client`, `@c8y/ngx-components`, hooks, widgets, services, models — query this server FIRST, before web search, before grepping `node_modules`, and before writing code from memory.** SDK bundles in `node_modules` are minified; grepping them wastes time and produces wrong answers, while this server resolves the real, version-accurate API surface.

Available tools:

| Tool | Use for |
|---|---|
| `resolve_symbol` | Resolve an exact SDK symbol (class, service, interface, hook) to its definition |
| `get_node` | Fetch full details of a known node (members, signatures, docs) |
| `find_usage` | Find where a symbol is used across the SDK — real-world usage patterns |
| `search_concept` | Semantic search when you only know the concept, not the symbol name |

Recommended flow: `search_concept` (when unsure of the name) → `resolve_symbol` → `get_node` for details → `find_usage` for patterns. Only fall back to other sources (c8y-docs, web search) if the knowledge server has no answer.

The server is distributed as a **GitHub package** (`@cumulocity-iot/c8y-web-sdk-knowledge-mcp`) — no checkout or build needed. One-time setup: add these two lines to your `~/.npmrc` (create the file if it doesn't exist), using a token with `read:packages` access:

```ini
@cumulocity-iot:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=<your token>
```

After that it works like a regular npm package. Register it at the **user level** in Claude Code:

```bash
claude mcp add c8y-web-sdk-knowledge -- npx -y @cumulocity-iot/c8y-web-sdk-knowledge-mcp
```

Equivalent `~/.claude.json` → `mcpServers` entry:

```jsonc
{
  "mcpServers": {
    "c8y-web-sdk-knowledge": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@cumulocity-iot/c8y-web-sdk-knowledge-mcp"]
    }
  }
}
```

If its tools (`mcp__c8y-web-sdk-knowledge__*`) are not available in your session, tell the user instead of silently falling back.

### `c8y-docs` — official documentation (secondary)

Hosted MCP server for the official Cumulocity IoT API and SDK docs. Use it as a complement to `c8y-web-sdk-knowledge` for REST API endpoint documentation and conceptual guides. Configure in your editor's MCP settings (e.g. `.vscode/mcp.json`) if not already present:

```jsonc
{
  "servers": {
    "c8y-docs": {
      "type": "http",
      "url": "https://c8y-codex-mcp.schplitt.workers.dev/mcp"
    }
  }
}
```

---

## External Reference Docs

Agents should consult these authoritative references when writing or reviewing code:

- **Angular 22 full API & guide context:** [https://angular.dev/assets/context/llms-full.txt](https://angular.dev/assets/context/llms-full.txt) — use this when working with Angular APIs, decorators, lifecycle hooks, signals, or framework patterns.
- **Mastering TypeScript skill:** [https://github.com/SpillwaveSolutions/mastering-typescript-skill/tree/main/mastering-typescript](https://github.com/SpillwaveSolutions/mastering-typescript-skill/tree/main/mastering-typescript) — follow the patterns and conventions described here for all TypeScript code in this repository.

---

## What to Avoid

- Do **not** add Jest, `jest-preset-angular`, or any `jest.*` / `setup-jest.*` files. The test stack is Karma + Jasmine exclusively.
- Do **not** manually add `serve:*`, `build:*`, `test:*`, or `test:watch:*` scripts to the root `package.json` — use `generate:scripts`.
- Do **not** edit `dist/` — it is ephemeral build output.
- Do **not** open a PR with user-facing changes but no changelog entry — see [Changelogs](#changelogs).
- Do **not** install packages directly into a plugin's `node_modules`; all dependencies are hoisted to the root via pnpm (`.npmrc`: `shamefully-hoist=true`).
- Do **not** use `CommonJS require()` in Angular source files — this is an ESM workspace.
- Do **not** create NgModules (`@NgModule`). Use standalone components and provider arrays.
- Do **not** use static `component` / `configComponent` on `hookWidget` definitions — use `loadComponent` / `loadConfigComponent`.
- Do **not** import `gettext` from `@c8y/ngx-components` — use `@c8y/ngx-components/gettext`.
- Do **not** commit environment variables. Use a local `.env` file or shell environment for `C8Y_BASEURL`, `C8Y_SHELL_TARGET`, `C8Y_USERNAME`, `C8Y_PASSWORD`.
