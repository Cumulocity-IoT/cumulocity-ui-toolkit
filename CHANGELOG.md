# UI Toolkit Changelog

## 2026.12.03 — review findings after the merge

- **operations-widget**: a form or confirmation closed with Esc while sending no longer closes the next one, and its button stays pending, so no second send (e2e tests with held requests).
- **energy-consumption-widget**: an older range's measurements that answer last are dropped (unit tests with overlapping fetches).
- **layered-map-widget**: alarm and event polling no longer renames markers from the alarms' or events' source names, which may be the names stored when they were raised; names come from the inventory.
- **SDK skills and `.pnpmfile.cjs`** (review comments): the copied `building-mock-worlds` and `developing-ui` skills use this repository's commands, Playwright and lazy widget registration instead of the SDK app template's; the pnpmfile no longer claims an after-install license check that does not run here. `AGENTS.md` lists the patches to keep after `c8y-ui skills .`.
- **fallow**: `.fallowrc.json` no longer turns off the unused-member, -input and -output checks for all of `packages/shared` (review comment). The override hid nothing today: without it fallow finds no such member in `shared`, and the gate now catches new ones.
- **navigation-and-search e2e**: the permanent-filter test arranges its critical alarms itself. CI pulls the live world for each run, and with a critical alarm below every branch the filter hid nothing (`Hides 0 of 48 assets`).

## 2026.12.03 — Playwright branch merged with main

The Playwright e2e suite meets main's changes since 2026.11.30:
- `main`'s kpi-trend-widget Cypress spec is ported to Playwright, including its accessibility states.
- The e2e jobs follow main's security changes on the Playwright side: no Actions caches (no Playwright browser cache either), the `e2e-agent` environment for `agent/*` branches, go-c8y-cli as a pinned release.
- CODEOWNERS and `.c8y-agent/config.yml` point at `test/playwright/` and `C8Y_BASEURL`.
- `test/package.json` has no `packageManager` of its own again: `test/` is a member of the root workspace and installs with the root's pnpm.
- main's template linting (`.html` and inline templates, angular-eslint's accessibility rules) applies to this branch's templates as well.
- `websocket-driver` is pinned to 0.8.2: GHSA-j7r2-xppq-m353 (high) was published against main's pin 0.8.1. The Cypress-only pins `systeminformation` and `joi` are dropped.
- `security.yml` (zizmor) on main's `c8y-ui-agent.yml`: the reusable workflow is pinned to the commit of v0.9.2, and its `issue_comment` trigger is accepted on its line (only owners, members and collaborators start a run by comment; c8y-ui-agent docs/workflow.md).
- `e2e:mock` treats a dev port that another program holds on all addresses (`*:9001`) as taken. Before, the run started anyway, and the browser's `localhost` could reach the other program (logins failed with 401).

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

## 2026.11.30 — pending buttons

- **Tests for races and failures**: mutation testing (bugs planted one at a time) found that most race and error-handling bugs passed every test. Each gap now has a test that fails with its bug: unit tests with hand-resolved promises and `fakeAsync`, and e2e tests with the new `test/playwright/support/requests.ts` (`holdRequests`, `orderRequests`, `failRequests`: requests held in flight, answered out of order, or failing). Real bugs they found are fixed in reminder and layered-map-widget (see their changelogs).
- **`PendingActionDirective`** in the shared library (`button[psPendingAction]`): runs an async action and keeps the button disabled with `btn-pending` and `aria-busy="true"` until it settles, so a double click submits once. The operations widget uses it; the mutation testing found the same double-submit risk in other plugins' save buttons.

## 2026.11.30 — e2e runner and CI fixes from the review

- **`shell-compat.yml` tested nothing**: the step that collects the plugins passed both spec name forms to one `ls`, which fails when either is missing, so the matrix was empty and the report took that for a pass. The list now comes from `node test/scripts/plugin-specs.mts`, and an empty list fails the run.
- **One rule for which specs belong to a plugin** (`test/scripts/specs.mts`, used by `playwright.config.ts` and both workflows): a spec whose name matches two packages (`kpi`, `kpi-widget`) belongs to the longer name.
- **`e2e:mock` back to back**: the port check covers `::1` as well as `127.0.0.1`, the dev server is stopped with its whole process group (also when its `pnpm` wrapper is gone already), and a dev server that exits before it answers fails the run. Before, the base branch's review screenshots could be taken from the change's dev server.
- **`e2e:mock` interrupted**: Ctrl+C or a SIGTERM ends the run through its clean-up: the mock is closed, the gaps file written and the review screenshots taken so far kept (`--open` is ended this way). A second Ctrl+C exits at once.
- **Review screenshots**: a run filtered through Playwright arguments (`-g`, a file filter) no longer replaces the plugin's complete set.
- **Accessibility scans**: a contrast failure in a shell theme color counts as the platform's only on the platform's own classes (links, `btn-*`, `text-primary`, `text-success`). A plugin's own class in such a color now fails. An element that re-rendered since the scan no longer stalls the test until its timeout.
- **Specs** select the plugins' elements through `data-cy` hooks and data attributes where they used positions or internal CSS classes.
- The e2e scripts have unit tests (`pnpm -C test run test:scripts`, in the pull request's review job).

## 2026.11.27 — ui-sdk 5.0.1: frozen clock without help, alerts by severity

**`@cumulocity-iot/ui-sdk` 4.0.0 → 5.0.1** (root and `test/`). In a frozen run (`--frozen`) a timer's callback now runs at the time it was set for, so debounces and `setTimeout` continue on a standing `Date`. The repository's `settleClock` helper, the `visitApp` wrapper that called it, and its 31 call sites are gone; `advanceClock` remains for code that compares two readings of `Date`. Shell alerts are asserted with the new `alerts.severity('danger' | 'success' | 'warning')` driver instead of `.alert-*` classes. The mock now writes and answers the current user's `customProperties` only with the user media type, as the platform does: the favorites-manager spec seeds and reads its favorites with it (before, the seeded favorites were silently dropped), and the navigation-and-search settings spec reads with it, so its check no longer passes on an empty answer.

**Accessibility in the e2e suite**: every view a spec photographs is also scanned with axe-core for WCAG 2.1 AA (`expectAccessible` in `test/playwright/support/a11y.ts`, `@axe-core/playwright` 4.14.0), limited to the plugin's own component. The first scans found missing names (selects, switches, icon-only buttons, map markers, a progress bar), broken list and listbox structure, a dangling `aria-activedescendant` and low-contrast text in eight plugins, fixed in their patch releases (see their changelogs). Contrast failures of the cockpit 1024.21 theme itself (`--c8y-brand-primary` `#119d11` on links and buttons at 3.58:1, `text-success` `#71a112` at 3.08:1) and the nested button in the `c8y-data-grid` header are the platform's: they are listed as `a11y-platform` annotations of the test instead of failing it.

**Skills and lint**: the SDK skills are refreshed (`pnpm exec c8y-ui skills .`), with the new `checking-accessibility` skill and review rule AP-27 (accessibility barriers in templates). `@angular-eslint/template/no-positive-tabindex` is an error, as in the ui-sdk lint template.

## 2026.11.26 — security workflow, PR template, SDK skills, e2e fixes

**CI**: every action in the workflows is pinned to a commit SHA, the release workflow builds without the pnpm cache and holds `contents: write` only in its release job, and the unused `pull-requests: write` is gone from the PR workflows (zizmor's high findings). `security.yml` (from the ui-sdk app template, without the license step that cannot run here) checks the production advisories from the lockfile, the dependency exceptions, secrets in the whole history (gitleaks) and the workflow files (zizmor, actionlint) on every pull request, push to `main` and daily. `pr-description.yml` warns when a pull request's description lacks a section of the new `.github/pull_request_template.md` (what and why, risk, read first, evidence, not verified, responsible). `e2e-test.yml` uploads the traces of a failed run before the frozen screenshot rerun, which used to wipe them. A plugin's specs are `<plugin>.spec.ts` and `<plugin>-*.spec.ts` (config and workflows), so a package name that is a prefix of another's no longer runs the other's specs.

**Skills**: the ui-sdk's `reviewing-code-quality`, `developing-ui`, `building-mock-worlds` (with the `world-builder` agent), `migrating-apps` and `ponytail` skills are copied into `.claude/skills/` (`pnpm exec c8y-ui skills .`); see `AGENTS.md` → Static Analysis.

**E2E**: the kpi-trend-widget and operations-widget templates carry `data-cy` hooks and state attributes, and the config specs locate Formly fields by label, so the specs no longer depend on internal CSS classes, generated ids or positions. `e2e-mock.mts`: a `--spec=` filter may contain `=`; a failed full run keeps the previous review screenshots; the file says why it exists next to `c8y-ui e2e`. The layered-map spec seeds its data on the page's clock (frozen runs), and the navigation-and-search detail spec asserts the exact available count.

## 2026.11.26 — ui-sdk 4.0.0: generated selectors and component drivers

**`@cumulocity-iot/ui-sdk` 3.0.0 → 4.0.0** (root and `test/`). `test/playwright/selectors.ts` is generated from the installed Web SDK (`pnpm run e2e:selectors`, committed, collapsed in PRs by `.gitattributes`); the specs use its keys instead of hard-coded Web SDK `data-cy` strings, so a selector the Web SDK renames is a type error. The shell's dashboard, widget configuration, data grid, confirm modal and alerts are driven by the ui-sdk's Playwright drivers (`shell(page)` in `test/playwright/support/dashboard.ts`); the hand-written dashboard helpers and their dispatched clicks are gone. `visitApp` now returns once the shell's header is up. CI checks that the selectors file matches the installed Web SDK (`c8y-ui selectors --check`).

**Build fix**: `packages/shared` imported `json-schema` with `import { type JSONSchema7 }`, which under `verbatimModuleSyntax` still loads the package at runtime; it was only installed as a transitive dependency of Cypress, so the plugin builds failed once Cypress was gone. The import is now `import type` (erased) and `@types/json-schema` is declared. ESLint warns on that import form from now on (`@typescript-eslint/no-import-type-side-effects`); the other occurrences in the plugins are a cleanup for a separate PR.

**Licenses**: the ui-sdk's `.pnpmfile.cjs` hook stops an install that adds a direct dependency with a license outside the allowed list (pnpm records its checksum in the lockfile). Its after-install check (`c8y-ui licenses`) cannot run here: `pnpm licenses list` fails on a git tarball dependency of the Web SDK (see `AGENTS.md` → Dependency Audit).

## 2026.11.24 — ui-sdk 3.0.0, review tools in CI

**`@cumulocity-iot/ui-sdk` 2.6.0 → 3.0.0** (root and `test/`). In 3.0.0 the `api` and `mock` fixtures talk to the mock directly (`C8Y_MOCK_URL`) instead of through the dev server's proxy, which dropped connections now and then; no spec fetched the app's own files through `api`, so the breaking part does not apply here. `pnpm exec c8y-ui review lint --base` (new errors, and warnings on the changed lines only) and `c8y-ui audit --base` (exceptions of the packages a change touches) replace the whole-repo variants in the PR review job. The mock answers the REST API with fake-c8y (ids in the platform's format, worlds validated like a tenant does, availability and user roles emulated); the suite needed no change for that. The SDK's optional Cypress peer is removed with an override (`"cypress": "-"`), so the audit stays at the two accepted AngularJS advisories.

**Review screenshots**: specs photograph their views with the `reviewScreenshot('<plugin>/<view>')` fixture; `pnpm run e2e:mock <plugin> --frozen` runs with the mock's clock at the world's `now` and the browser's `Date` standing still, so two runs render the same. `e2e-test.yml` takes them on the change and on `main` and lists the views that differ on the run's summary page, with a before/after/difference report as an artifact; nothing is committed. Debounced fields get `advanceClock(ms)` after typing. The e2e summary also lists the requests the mock could not answer, and the pulled world is validated (`c8y-ui world check`) before the run.

**Static analysis on every pull request** (`pull-request.yml` → `review`): risk and size of the change (`c8y-ui review risk`), the dependency exceptions and ignored advisories that became fixable (`c8y-ui audit`), and fallow (`c8y-ui fallow audit`): dead code, complexity and duplication, gated on what the change introduces, with the repository's exclusions in `.fallowrc.json`. ESLint gets the SDK's `c8y/no-unmanaged-subscribe` rule (warning) and blocks the deprecated `HOOK_*` tokens.

**Workspace**: `test/` is installed by the root `pnpm install` (its own `packageManager` and the separate install step in the workflows are gone); the unused `dotenv`, `wait-on` and `@c8y/client` (test) dependencies are removed, the ESLint config's `@eslint/js`, `@eslint/eslintrc` and `globals` are declared, and the `globals` override moved from `pnpm-workspace.yaml` (ignored by pnpm 10 next to `package.json` overrides) into `package.json`.

## 2026.11.19 — Playwright e2e

**E2E suite rewritten in Playwright** on `@cumulocity-iot/ui-sdk` 2.6.0 (its new `@cumulocity-iot/ui-sdk/playwright` fixtures: `visitApp`, `mock`, `api`). Cypress, `cumulocity-cypress`, `cypress-terminal-report` and the per-plugin Cypress configs are gone; every plugin's specs live in `test/playwright/<plugin>*.spec.ts` and run only against the tenant mock. Commands: `pnpm run e2e:install` (once, the Chromium build), `pnpm run e2e:mock <plugin>` (`--open`, `--headed`, `--spec=<filter>`); the real-tenant scripts (`e2e:run:*`, `e2e:open:*`, the root `.env`) are removed.

**CI**: `e2e-test.yml`, `shell-compat.yml` and the agentic issue loop install the Playwright browser instead of the Cypress binary and upload `test/playwright-results` (traces, screenshots) on failure; `shell-compat.yml` derives the plugin list from the spec names. The issue loop's validator runs `pnpm run e2e:mock <plugin>` on the mock, so the workflow pulls the world from windy-dev instead of writing a Cypress `.env`.

**Dependencies**: the Cypress-only pins went with it — `systeminformation` override, `extract-zip` advisory ignores, the Cypress peer rules.

**Docs**: `test/AGENTS.md`, `test/README.md`, the root `AGENTS.md` and the skill, renamed to `write-e2e-cumulocity-playwright-test`.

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
