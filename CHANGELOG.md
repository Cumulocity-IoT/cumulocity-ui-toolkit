# UI Toolkit Changelog

## 2026.12.14 — Web SDK 1025 / Angular 22

**Breaking**: all plugins are built for Cumulocity Web SDK 1025.15.10 and Angular 22 and need a cockpit on 1025.15.10 or newer: the plugins share Angular 22.3.0 with the shell, and earlier 1025 cockpits (1025.0.0: Angular 22.2.4) share an older one. Every plugin gets a new major (0.x: minor) version; see each plugin's changelog. The migration followed the ui-sdk's `migrating-apps` skill (`c8y-ui migrate report | reference | bump`). Neither breaking REST API change between 1024.21.3 and 1025.15.10 affects the toolkit: no plugin writes user passwords or binds SmartREST external IDs.

**Angular 22**: Angular's own migrations ran. Components without an explicit strategy keep the former default change detection (`ChangeDetectionStrategy.Eager`), `provideHttpClient(withXhr())` keeps the XHR backend in the reminder plugin, and the shared library and the specs suppress the new `nullishCoalescingNotNullable` / `optionalChainNotNullable` diagnostics. `DomService` (shared) uses `createComponent()` instead of the removed `ComponentFactoryResolver`. ngx-bootstrap 22 provides `BsModalService` in the shell's root injector, and the 1025 `CoreModule` no longer brings `ModalModule.forRoot()`, so modals opened by a plugin could not inject the plugin's services (`NG0201`: the reminder, release notes and tenant option modals did not open). The provider arrays that open modals now include `provideModalServices()` (shared), which gives each plugin its own `BsModalService`. The Angular runtime packages are overridden to 22.3.0, the version the 1025.15.10 cockpit shares: with 22.3.3, module federation loaded a second Angular next to the shell's. `ng2-charts` 9 → 11, `ngx-echarts` 21 → 22, `ngx-bootstrap` 22, `monaco-editor` 0.58, `ng-packagr` 22.

**TypeScript 6**: the root `tsconfig.json` sets `types: ["*"]` and `noUncheckedSideEffectImports: false`, the TypeScript 5 defaults that the specs (jasmine types) and the locale imports (`import './locales/de.po'`) need. `test/tsconfig.json` targets ES2022 instead of ES5, which TypeScript 6 deprecates: compiled for ES5 by TypeScript 6, spreading a `Map` (`[...map]`) gave an empty array, and the setup of the navigation-and-search filter, rollups and settings specs failed.

**Tooling**: `@angular-eslint` 21 → 22, which no longer ships the eslintrc configs: `eslint.config.mjs` takes the template rules from the flat configs of the new `angular-eslint` package (with `typescript-eslint`). The `@angular-devkit/build-angular@21` pin and the `schema-utils>webpack` peer rule are gone: build-angular 22 builds every plugin with webpack 5.112. The `vite@7` override is gone too, since nothing uses Vite 7 anymore; it also narrowed a Vite 8 peer range. New overrides: `@emnapi/core` and `@emnapi/runtime` (from the Web SDK 1025 app template, for `oxc-parser` in `@angular/build` 22), and `http-proxy-middleware@4` → `^4.2.2` (GHSA-hvp5-3mrg-q5hg, high, via the 1025 devkit's dev server). `istanbul-lib-instrument` is a devDependency, as the Angular CLI migration adds it for Karma coverage.

**Test infrastructure**: `test/` uses `@c8y/client` 1025.15.10, and its `c8y-ui.json` the 1025.15.10 shells. It also has `@babel/core` 7 as a devDependency for `@cypress/grep`, since Angular 22 brings Babel 8 into the hoisted layout.

## 2026.12.07 — cross-spawn, websocket-driver and engine.io overrides

**Dependencies**: the dependency audit failed every pull request on four high advisories published on 2026-12-04, hours after the previous override change. `pnpm.overrides` force the first patched releases: `cross-spawn` 6.0.8 and 7.1.1 (GHSA-w3gc-668g-rf8f, command injection on Windows; were 6.0.7 and 7.1.0), `websocket-driver` 0.8.3 (GHSA-mxfr-rg9v-vp3c and GHSA-pgmr-8h6h-x8vv, dev server; was 0.8.2) and `engine.io` 6.6.13 (GHSA-c8pq-854x-25q2, Karma; was 6.6.12). The `cross-spawn` and `websocket-driver` pins stay exact; `AGENTS.md` lists when each goes back to a `^` range. `engine.io` is on `^6.6.13`: that release is the latest and 14 days old.

## 2026.12.04 — C8Y UI Agent 0.12.0

**CI**: the C8Y UI Agent is pinned to v0.12.0 ([c8y-ui-agent#30](https://github.com/Cumulocity-IoT/c8y-ui-agent/pull/30)). The agent knows its deadline, a minute before the job's `timeout-minutes`, and is told to commit and write its result before it. A run that fails says why: the time limit, the budget, or the turn limit. Changes the agent did not commit are kept in the run's artifact as a `wip` commit. Each playbook keeps its own status comment, so a failed `fix` run no longer replaces the `triage` answer, and `agent:done` and `agent:failed` are no longer set together (#130). A run's model spend limit is raised from 10 to 20 US dollars: the default stopped the accessibility run of #157 before its verifier review.

## 2026.12.04 — websocket-driver and DOMPurify overrides

**Dependencies**: the dependency audit failed every pull request on two high advisories published on 2026-12-03. `pnpm.overrides` force the first patched releases: `websocket-driver` 0.8.2 (GHSA-j7r2-xppq-m353, dev server; was 0.8.1) and `dompurify` 3.5.0 (GHSA-hrxw-jjj6-2g2j; was ≥ 3.4.17). DOMPurify comes with the Web SDK (`@c8y/ngx-components`, `@c8y/ng1-modules`) and `monaco-editor`. Both pins are exact for now; `AGENTS.md` lists when each goes back to a `^` range.

## 2026.12.04 — allowances in accessibility scans

**Test infrastructure**: `checkA11y(selector, allow?)` (`test/cypress/support/a11y.ts`) takes an optional list of `{ rule, selector }` allowances: that one rule is not reported for elements matching the selector, for platform findings a plugin must not fix itself (first use: the default link color of the favorites list's Name cell). Each allowance needs a comment at the call site. Existing calls are unchanged (#130).

## 2026.12.04 — e2e for test changes

**CI**: `e2e-test.yml` also runs the e2e suites that a change under `test/` or in `packages/shared` can affect (#151). A plugin's config or spec runs that plugin (specs through the config's spec patterns), `packages/shared` and every other file under `test/` (runner, support files, base config, dependencies) run every plugin, and so does a change to `e2e-test.yml` itself. Before, these pull requests ran no e2e at all. `e2e-test.yml` and `pull-request.yml` no longer end as failed when a pull request changes no plugin: their guard compared an array with a string, which never matched, so the empty matrix job ran.

## 2026.12.04 — navigation-and-search e2e on the mock

**Test infrastructure**: `test/scripts/e2e-mock.mts` starts one `cypress run` per spec file. With Chromium, the Cypress server crashed (`Error: * is not a valid URL`) when the second spec file of a run started. Every file still runs, and the run fails if any file fails. A new shared command, `cy.stubAvailability(deviceId, status, lastMessage)` (`test/cypress/support/commands.ts`), stubs a device's `c8y_Availability` into inventory responses, since the mock, like the platform, drops the fragment from writes. `lastMessage` is a required argument and is never taken from the clock, so tests with frozen dates can set it (#147).

## 2026.12.04 — C8Y UI Agent 0.11.0

**CI**: the C8Y UI Agent is pinned to v0.11.0, and its workflow also runs on pull request reviews and line comments. `@c8y-ui-agent [request]` on the agent's own pull request, in the conversation, a review, or a line comment, starts a rework round: the agent reacts with 👀, reads the reviews and the unresolved threads, adds commits to the branch, answers in the threads, and posts its status on the pull request ([c8y-ui-agent#28](https://github.com/Cumulocity-IoT/c8y-ui-agent/pull/28)). Before, a command on a pull request started nothing and said nothing (#150).

## 2026.12.04 — C8Y UI Agent 0.10.0

**CI**: the C8Y UI Agent is pinned to v0.10.0. In `fix` runs, code comments and commit messages state only confirmed causes; the agent follows the `AGENTS.md` on the path of each changed file, such as `test/AGENTS.md`; and its pull requests name the CI job that runs the change, or none, and list setup changes that change what a test covers ([c8y-ui-agent#23](https://github.com/Cumulocity-IoT/c8y-ui-agent/issues/23)).

## 2026.12.03 — one pnpm version

**Test infrastructure**: `test/package.json` pins `pnpm@10.6.0`, like the root, instead of `pnpm@11.0.9`. pnpm started by corepack inside `test/` stopped on the mismatch, so the C8Y UI Agent's e2e `check` could not run in this repository (#147). CI already used 10.6.0.

## 2026.12.03 — C8Y UI Agent 0.9.2

**CI**: the C8Y UI Agent is pinned to v0.9.2, and the caller passes the names of the world's credentials (`C8Y_UI_AGENT_HOST`, `_TENANT`, `_USER`, `_PASSWORD`, `_TOKEN`). In v0.9.1 the prepare job could not read the secrets of the environment `c8y-ui-agent-world`, so every run stopped before the agent started ([c8y-ui-agent#21](https://github.com/Cumulocity-IoT/c8y-ui-agent/issues/21)). The values still come from the environment only; the repository has no secrets of these names.

## 2026.12.03 — C8Y UI Agent

**CI**: the [C8Y UI Agent](https://github.com/Cumulocity-IoT/c8y-ui-agent) GitHub App runs on this repository (`.github/workflows/c8y-ui-agent.yml`, pinned to v0.9.1). The label `agent:<playbook>` (e.g. `agent:fix`), a comment `@c8y-ui-agent <playbook>`, or a manual run starts it on an issue. `.c8y-agent/config.yml` has it pull the e2e world with the credentials of the environment `c8y-ui-agent-world` (#145).

**Security**: the e2e jobs of `e2e-test.yml` and `shell-compat.yml` no longer restore Actions caches (pnpm store, Cypress binary, shell builds). They hold the tenant password, and the agent's job on `main` can write cache entries that every branch reads. go-c8y-cli is installed from a pinned release checked against its checksum, instead of the latest release from a cache. The e2e jobs take longer, since they download everything on each run.

## 2026.12.03 — approval for agent e2e runs

**CI**: e2e jobs on the C8Y UI Agent's branches (`agent/*`) take the tenant credentials from the environment `e2e-agent`, which requires an approval, instead of `e2e`. The agent may change specs and `package.json` scripts, so its e2e runs no longer get the password before someone has looked at the change (#139). Other branches are unchanged.

## 2026.12.03 — code owners

**Process**: `.github/CODEOWNERS` names an owner per plugin (its package, e2e config and specs), with the UI Guild as the catch-all for `shared`, `smart-views`, `events-graph-widget` and everything outside the packages. GitHub requests the owners' review on every pull request that changes their files (#138).

## 2026.12.02 — agentic issue loop removed

**CI**: the agentic issue loop (`.github/workflows/agentic-issue-loop.yml`, `.github/agents/issue-loop.yaml`) is removed. The [C8Y UI Agent](https://github.com/Cumulocity-IoT/c8y-ui-agent) GitHub App replaces it; both start on the label `agent:fix`, so keeping the loop would start two agents on one issue. The loop's secrets `AGENT_GITHUB_PAT` and `C8Y_KNOWLEDGE_NPM_TOKEN` are no longer used.

## 2026.12.02 — security overrides

**Dependencies**: the dependency audit failed every PR on 3 critical and 30 high advisories published since 2026-11-12, all in build, dev-server and test tooling (none is bundled into a plugin). `pnpm.overrides` force the first patched releases: `cross-spawn` 6.0.7 / 7.1.0, `engine.io` 6.6.12, `http-proxy-middleware` ≥ 2.0.12 / ≥ 3.0.11, `tar` 8.0.2 (a major bump under `node-gyp` and `pacote`; tar 7 has no fix), `websocket-driver` 0.8.1 and `ws` 8.23.0. Releases younger than two weeks are pinned exactly; `AGENTS.md` lists when each goes back to a `^` range.

## 2026.11.30 — ui-sdk 5.0.1, accessibility scans

**Test infrastructure**: `@cumulocity-iot/ui-sdk` 2.3.3 → 5.0.1 (root and `test/`). The majors in between change the mock's engine (fake-c8y: writes are validated, world ids must be numeric) and add Playwright and license tooling the toolkit does not use. The windy-dev world passes `c8y-ui world check`, and the SDK APIs the toolkit uses are unchanged.

**Accessibility**: e2e specs can scan a plugin's components with axe-core against WCAG 2.1 AA (`cypress-axe`, `axe-core`; helper `checkA11y` in `test/cypress/support/a11y.ts`), following the ui-sdk's new `checking-accessibility` skill. The KPI trend widget is the first plugin with these scans. ESLint lints templates again, `.html` files and inline `template:` blocks, with angular-eslint's accessibility rules and `no-positive-tabindex` (from the ui-sdk lint template) as errors; `.html` files had been ignored entirely. 19 templates in 8 packages (shared included) with existing findings are on a baseline list in `eslint.config.mjs` that reports them as warnings until they are fixed. Prettier stays off for `.html` (56 files would need reformatting).

**Bug fix**: `e2e:mock` left `ng serve` running after every run. The next run could not bind the port and tested against the old dev server's build. It now stops the dev server's process group and refuses to start when the port is taken.

## 2026.11.13 — kpi-trend-widget

**New plugin**: `packages/kpi-trend-widget`, one measurement as a radial gauge or compact tile with its trend over a time window as a sparkline. Moved from the DER Add-on (c8y-windy-solution), where it was built on the same Web SDK line. The widget id stays `windy.kpi-trend`, so dashboards created there keep working. Registered in `angular.json` with build, serve and test targets, covered by unit tests (gauge geometry) and an e2e suite on the tenant mock. See `packages/kpi-trend-widget/CHANGELOG.md`.

## 2026.11.06 — ui-sdk 2.3.3

**Test infrastructure**: `@cumulocity-iot/ui-sdk` 1.3.1 → 2.3.3 (root and `test/`). `test/config/base.config.ts` passes `C8Y_MOCK_URL` to Cypress, so the SDK's support file reports each test to the mock and the mock's gap report lists the tests behind each gap (needed by the C8Y UI Agent's `prove_regression`). The SDK APIs the toolkit uses (`readConfig`, `writeConfig`, `startProjectMock`, `pullWorld`, `/vite`, `/cypress`) are unchanged.

**Dependencies**: `peerDependencyRules` accepts Cypress 15 for `@cumulocity-iot/ui-sdk` and `cumulocity-cypress` (both declare Cypress 14), and webpack 5.105 for `schema-utils` (the `@angular-devkit/build-angular` pin holds webpack below 5.112). Without them a non-frozen `pnpm install` failed on `main` too; the reasons are in `AGENTS.md`. Overrides for two more high advisories: `follow-redirects` ≥ 1.16.2 (GHSA-mrwp-f3q8-3g9p) and `joi` pinned to 18.3.1, the first patched release (GHSA-4528-x5fx-h6hg; exact for now, like `systeminformation`, see `AGENTS.md`).

## 2026.10.30 — navigation-and-search

**Renamed plugin**: `packages/asset-navigator` is now `packages/navigation-and-search` (Angular project `plugin.navigation-and-search`, scripts `build:` / `test:` / `serve:navigation-and-search`, `e2e:mock navigation-and-search`, specs `navigation-and-search-*.cy.ts`). Context path and plugin key stay `ps-iot-pkg-asset-navigator-plugin`. Its settings moved into a bottom drawer — see `packages/navigation-and-search/CHANGELOG.md` (1.3.0).

**CI**: the dependency audit runs before `pnpm install`, so a flagged package is never installed. The PR and e2e workflows skip packages a PR deletes or renames, which have no directory left to test.

**Dependencies**: `systeminformation` (via Cypress) is pinned to 5.33.16, the first patched release, with a `pnpm.overrides` entry (GHSA-3f7j-7jwc-fxfj, Windows command injection). The pin is exact rather than `^` so that a release published the same day is not pulled in; `AGENTS.md` notes when to relax it.

## 2026.10.27 — shell compatibility check

**CI**: `shell-compat.yml` checks daily whether a newer cockpit CD release than the pinned Web SDK version is out and, if so, runs every plugin's e2e suite on the tenant mock inside it. A failure opens a `shell-compat` issue (or comments on the open one for that version); a pass closes it. `e2e-test.yml` names its screenshot artifacts per plugin, so PRs that change several plugins no longer fail on duplicate artifact names.

**Test infrastructure**: `e2e-mock.mts` takes `E2E_SHELL_VERSION` (run in another cockpit release) and `E2E_MOCK_GAPS=<file>` (list the requests the mock does not emulate).

## 2026.10.27 — Web SDK 1024 / Angular 21 (release v1.0.0)

**Breaking**: all plugins are built for Cumulocity Web SDK 1024.21.x and Angular 21 and need a 1024 cockpit; release v1.0.0 is the first of that line. Every plugin last released on 1023 gets a new major (0.x: minor) version — see each plugin's changelog.

**Review fixes** (per plugin in the plugin changelogs): bugs found reviewing the branch, each with a unit test that fails without the fix — events-graph bar placement, CSV injection and escaping, smart-view queries lost on edit, reminder tenant defaults, IndexedDB cache fallbacks, asset-navigator high-volume loading and search, layered-map resize on GridStack dashboards, tenant option import.

**Tooling**: class members ordered as the lint rule requires (no warnings left); `ignoreRestSiblings` for `no-unused-vars`; `@angular-eslint` template packages 20 → 21; `@types/jsoneditor` instead of an `any` declaration; `.pnpmfile.cjs` removed (devkit 1024 pins TypeScript 5.9.3 itself); index-db-cache is a provider array instead of an NgModule (exposed name unchanged). The `@angular-devkit/build-angular` override is documented in `AGENTS.md`.

**Test infrastructure**: `test/` uses `@c8y/client` 1024.21.3 like the rest of the workspace; real-tenant e2e runs default to the `cockpit` shell (was `cockpit-test-1023`).

## 2026.10.27 — ui-sdk 1.3.1

**Test infrastructure**: `@cumulocity-iot/ui-sdk` 1.2.0 → 1.3.1 in `test/`. The release brings `c8y-ui dev --apps <dir>,…` (several plugins with hot reload behind one router on the tenant mock) and its Vite plugin now shares every sub-entry the dev shell provides (`@c8y/ngx-components/device-grid`, `ngx-bootstrap/modal`, …), which fixes `NG0201` provider errors of such components in Vite dev.

**Dev tooling**: `pnpm run dev [<folder> …]` serves all (or the given) plugins with hot reload on the tenant mock — a thin wrapper (`tools/dev.mts`) around `c8y-ui dev --apps`; each plugin has a three-line `vite.config.ts` calling the ui-sdk's `c8yVite`. Root dev dependencies: `@cumulocity-iot/ui-sdk`, `vite` 8, `@module-federation/vite`, `@oxc-angular/vite`; `peerDependencyRules` lets `@module-federation/vite` take Vite 8 (the `vite@7` security override otherwise narrows its peer range).

## 2026.10.26 — ui-sdk Cypress helpers

**Test infrastructure**: the e2e specs use the Cypress helpers of `@cumulocity-iot/ui-sdk` 1.2.0 (`cy.visitApp`, `AddWidgetDialog`, `Dashboard`, dashboard/widget selectors) instead of the suite's own support library, which is removed. `test/config/base.config.ts` passes the shell and the `?remotes=` value as `C8Y_SHELL` / `C8Y_REMOTES`.

## 2026.10.26 — type-only imports

**Code**: type-only imports and exports are marked with `type` across all packages (`verbatimModuleSyntax` in `tsconfig.json`, ESLint `consistent-type-imports` / `consistent-type-exports`), so the plugins also run under per-file compilers such as a Vite dev server. Rule in `AGENTS.md` → Code Conventions.

- **tenant-option-management**: the JSON editor re-exported its interfaces as values and the grids used `ColumnDataType.*` from a `const enum` that `@c8y/ngx-components` does not export at runtime — both broke the plugin in a Vite dev server (`does not provide an export named 'IError'`). The column types are literals now.
- **shared**: `GridColumnWidthService` and `LocationRealtimeService` use `inject()` instead of constructor parameters.

**asset-navigator 1.2.0**: no longer assumes the windy wind-farm data model — device/asset counts, availability from `c8y_Availability`, and a configurable detail panel described by a JSON Schema data contract (with a "Detail fields…" editor in the options menu) — see `packages/asset-navigator/CHANGELOG.md`.

**asset-navigator 1.1.0**: options menu for the asset tree (search, shortcut, Pinned & Recent, inventory fallback without DTM), stored per user — see `packages/asset-navigator/CHANGELOG.md`.

**New plugin**: `packages/smart-views` (from #70) — query-driven asset views with a configuration page under Settings and CSV export, now on Web SDK 1024.21.x / Angular 21. Registered in `angular.json` with build/serve/test targets and covered by unit tests and an e2e suite on the tenant mock. See `packages/smart-views/CHANGELOG.md`.

**Shared library** (additive, no change for existing plugins): `CsvExportService` (CSV conversion + browser download), DTM models and `DtmService.getAssetDefinition()` / `getPropertyDefinitions()`.

**New plugin**: `packages/events-graph-widget` — device events as colored state bars on a zoomable timeline, moved into the monorepo from PR #34 and ported to Web SDK 1024 / Angular 21. See `packages/events-graph-widget/CHANGELOG.md`.

**Dependencies**: Pinned `undici@7` to `^7.30.1` via a pnpm override to fix GHSA-xjj6-f33q-929c (denial of service on excessive content-encodings), which failed the `pnpm audit` CI step. It reaches the workspace through `@angular/build` and `@c8y/devkit`. The accepted (unfixable) advisories on the audit ignore list are now documented in `AGENTS.md` → Dependency Audit.

## 2026.10.23

**New plugin**: `packages/asset-navigator` — asset tree explorer drawer in the navigator and a global asset search (`⌘K` / `Ctrl+K`), ported from the windy solution. See `packages/asset-navigator/CHANGELOG.md`.

**Docs**: `AGENTS.md` now requires changelog entries for every user-facing change (per-plugin `CHANGELOG.md` plus this file for repository-wide changes).

## 2026.05.13

**Build Tools**: Added new locale conversion utility:

- Created `tools/convert-locales.js`: Automatically converts JSON locale files to PO (gettext) format for easier translation management
- Added `locales:convert` script to root `package.json`
