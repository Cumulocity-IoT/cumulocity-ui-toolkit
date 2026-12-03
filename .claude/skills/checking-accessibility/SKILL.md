---
name: checking-accessibility
description: >-
  Check a Cumulocity Web SDK app or plugin against WCAG 2.1 AA, the accessibility level Cumulocity aims for: lint on
  the templates, axe-core scans of the app's own views, widgets, widget configurations and modals on the mock
  (Playwright or Cypress), and a keyboard and zoom walk in the browser. Separates the app's findings from the
  platform's (shell, @c8y/ngx-components), reports them by WCAG success criterion, and fixes the app's on request.
  Use for "accessibility", "a11y", "WCAG", "screen reader", "keyboard navigation", "focus", "contrast", "ACR",
  "VPAT", "Section 508", "EN 301 549", and after building or changing a view, widget or form.
---

# Checking accessibility (WCAG 2.1 AA)

Cumulocity aims to meet WCAG 2.1 level AA and publishes Accessibility Conformance Reports (ACRs) for the platform
([accessibility statement](https://cumulocity.com/docs/service-terms/accessibility/)). An app or plugin runs inside
the platform's shell, so its users meet both as one UI. How to write accessible templates is in `developing-ui` →
`references/frontend-rules.md` → *Accessibility*; this skill checks the result.

Three layers, because each finds what the others cannot (checked on the mock with Web SDK 1024.24):

| Layer | Finds | Misses |
|---|---|---|
| `pnpm lint` (angular-eslint accessibility rules, `.html` and inline templates) | clickable elements without keyboard handler or focus, `<img>` without `alt`, `tabindex` > 0, a `<label>` not tied to its control (warning) | an icon-only button without a name, an `<input>` with no label at all, contrast, everything rendered from data |
| axe-core on the mock, limited to the app's components | missing names, labels and `alt`, contrast, invalid ARIA, in the rendered page with the world's data | a clickable `div`, focus order, focus traps, behaviour over time |
| keyboard and zoom walk (Playwright MCP) | tab order, visible focus, modals, Esc, reflow at 320 px, announcements | what a real screen reader does with it |

Two ways to use it:

- **A change** (the app's `AGENTS.md` rule, `developing-ui`): a new view, widget, widget configuration, modal or form, or a change to its
  template or styles. Steps 2 and 3 for those components, step 4 for what changed, and the report only when
  something fails or belongs to the platform.
- **An audit** (when asked): every step, for the whole app.

An app without e2e tests (`c8y-ui create --no-e2e`) has no spec to put the scan in: lint and step 4 only, and say so.

## 1. Scope

List what the change touches (everything for an audit): views, widgets, widget configurations, modals, forms.
For each, note the host component's tag (its `selector`) and how to open it on the mock: a route, a dashboard, a
button that opens the modal. Lint runs on the files; axe and the walk need the rendered component.

## 2. Lint

`pnpm lint`; report the `@angular-eslint/template/*` findings of the scoped files with their success criterion.
`label-has-associated-control` is a warning in the app template because the Web SDK's samples put a bare `<label>`
next to the control inside `c8y-form-group`. It is still a WCAG failure (1.3.1, 4.1.2): axe reports the same control
as "Form elements must have labels". Fix it with `<label for="…">` and the control's `id`. An app whose
`eslint.config.mjs` lacks `no-positive-tabindex` is older than the SDK: copy the rule from
`node_modules/@cumulocity-iot/ui-sdk/templates/lint/eslint.config.mjs`.

## 3. axe scan on the mock

Set up once (a dev dependency; it installs under the supply-chain settings, and axe-core's MPL-2.0 license is on the
default allow list):

```sh
pnpm add -D @axe-core/playwright          # Playwright
pnpm add -D cypress-axe axe-core          # Cypress, then add `import 'cypress-axe'` to cypress/support/e2e.ts
```

One test per view, widget, widget configuration, modal or form, in `playwright/a11y.spec.ts`. The route, tags and widget
name below are the `widget` template's; use the app's own. `./selectors` is written by `pnpm exec c8y-ui selectors`.

```ts
import AxeBuilder from '@axe-core/playwright';
import { drivers, expect, test } from '@cumulocity-iot/ui-sdk/playwright';
import { selectors } from './selectors';

// WCAG 2.1 level A and AA: the level Cumulocity aims for.
const WCAG_21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/** The violations as readable lines, so a failing test names rule, impact and element. */
async function violations(axe: AxeBuilder): Promise<string[]> {
  const result = await axe.withTags(WCAG_21_AA).analyze();
  if (result.incomplete.length > 0) {
    console.warn(`axe could not decide, check by hand: ${result.incomplete.map(i => i.id).join(', ')}`);
  }
  return result.violations.flatMap(v =>
    v.nodes.map(n => `${v.id} (${v.impact}): ${v.help} at ${n.target.join(' ')}`)
  );
}

test.beforeEach(async ({ mock }) => {
  await mock.reset();
});

test.describe('Accessibility (WCAG 2.1 AA)', () => {
  test('hook links view', async ({ page, visitApp }) => {
    await visitApp('/codex-hook-links');
    await expect(page.locator('c8y-app-sample-view')).toContainText('hookAction');
    // Only the app's own component: the shell around it is the platform's.
    expect(await violations(new AxeBuilder({ page }).include('c8y-app-sample-view'))).toEqual([]);
  });

  test('sample widget and its configuration', async ({ page, visitApp }) => {
    const { dashboard, widgetConfig } = drivers(page, selectors);
    await visitApp('/group/1001');
    await dashboard.addWidget('Module Federation widget');
    await expect(widgetConfig.section('Settings').locator('textarea')).toBeVisible();
    expect(await violations(new AxeBuilder({ page }).include('c8y-sample-plugin-config'))).toEqual([]);
    await widgetConfig.section('Settings').locator('textarea').fill('Hello');
    await widgetConfig.save();
    await expect(page.locator('c8y-sample-plugin')).toContainText('Hello');
    expect(await violations(new AxeBuilder({ page }).include('c8y-sample-plugin'))).toEqual([]);
  });
});
```

With Cypress, `cypress/e2e/a11y.cy.ts`:

```ts
// WCAG 2.1 level A and AA: the level Cumulocity aims for.
const WCAG_21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/** Fails with the violations as readable lines: rule, impact and element. */
function checkA11y(selector: string): void {
  cy.injectAxe();
  cy.checkA11y(selector, { runOnly: { type: 'tag', values: WCAG_21_AA } }, violations => {
    const lines = violations.flatMap(v =>
      v.nodes.map(n => `${v.id} (${v.impact}): ${v.help} at ${n.target.join(' ')}`)
    );
    expect(lines).to.deep.equal([]);
  });
}

describe('Accessibility (WCAG 2.1 AA)', () => {
  it('hook links view', () => {
    cy.visitApp('/codex-hook-links');
    cy.get('c8y-app-sample-view').should('contain', 'hookAction');
    // Only the app's own component: the shell around it is the platform's.
    checkA11y('c8y-app-sample-view');
  });
});
```

`cy.injectAxe()` goes after `cy.visitApp` (the page it runs in), and again after a full page load.

Rules:

- Always limit the scan to the app's component (`include('<tag>')`, `checkA11y('<tag>')`). A modal or drawer the
  app opens is rendered outside the view's tag (the widget configuration sits in the shell's `c8y-bottom-drawer`):
  scan it by its own component's tag while it is open.
- Scan after the data has rendered (wait for a row or a value), and in each state the change adds: empty list,
  error, open dropdown, expanded row.
- Keep the scans green by fixing the app, not by `disableRules` or `exclude`. A rule that is wrong for one element
  gets `disableRules(['<id>'])` on that test only, with a comment why, for the reviewer to accept.
- `incomplete` results (axe could not decide, for example contrast over an image or gradient; the helper prints
  their rule ids) are checked by hand in step 4. cypress-axe's `checkA11y` passes only the violations.
- Once per audit, scan the whole page too (`new AxeBuilder({ page })` without `include`), in a temporary test that
  is not committed: the shell's own findings would fail the suite for good. Findings outside the app's tags are the
  platform's: they go into the report's *Platform* section and are not worked around in the app. Seen on
  the cockpit 1024.24 shell: `html-lang-valid` (`<html lang="en_US">`), `label-content-name-mismatch` on the user
  menu toggle (`.drawer-toggle`).

Run with `pnpm e2e --spec playwright/a11y.spec.ts` (`cypress/e2e/a11y.cy.ts`), as in `writing-e2e-tests` → *Verify in
a loop*. The spec stays in the suite, so CI keeps checking it.

## 4. Keyboard and zoom walk

With `pnpm start` running, walk each scoped component in the browser (Playwright MCP). Per item, note pass or the
finding:

| Check | WCAG |
|---|---|
| Tab from the shell's header into the app: every control is reached and works with Enter / Space; focus never gets stuck | 2.1.1, 2.1.2 |
| Focus order follows the reading order; focus is visible at every step (take a screenshot where unsure) | 2.4.3, 2.4.7 |
| A modal takes focus, keeps it inside, closes with Esc, and gives focus back to the button that opened it | 2.1.2, 2.4.3 |
| `browser_snapshot` (the accessibility tree): every control has a role and a name, and the name contains its visible label | 4.1.2, 2.5.3 |
| `browser_resize` to 320 × 800: the app's content needs no horizontal scrolling and nothing is cut off; `browser_resize` to 640 × 400 (1280 × 800 at 200 % zoom) likewise | 1.4.10, 1.4.4 |
| Tooltips and popovers close with Esc and stay open while the pointer is on them | 1.4.13 |
| Status is not shown by color alone (an icon or text with every status color) | 1.4.1 |
| A result, a saved form, a loading end is announced (`role="status"`, `aria-live`, `AlertService`) | 4.1.3 |
| A form error names the field and says how to fix it | 3.3.1, 3.3.3 |

## 5. Report

```
| WCAG | Level | Where | Finding | Found by | Fix |
|------|-------|-------|---------|----------|-----|
| 4.1.2 | A | src/app/widget/sample-widget-config.component.ts:33 | textarea has no accessible name | axe, lint (warning) | <label for="sample-text"> + id |
```

Then:

- **Platform** (not fixable in the app): rule, element, the shell or `@c8y` component, the Web SDK version. The user
  decides whether to report it to Cumulocity (contact on the accessibility statement).
- **Not checked**: at least real screen readers (NVDA, JAWS, VoiceOver), and whatever the scope left out.

The report is evidence for an app's own conformance statement, not an ACR: an ACR rates every success criterion of
the whole product, which a person does.

## 6. Fix (on request)

Fix the app's findings in its components, following `developing-ui` → `references/frontend-rules.md`. Rerun lint and
the spec until both are clean, then walk the changed items of step 4 again.

## Done when

- [ ] Scope listed: every view, widget, widget configuration, modal or form with its tag
- [ ] `pnpm lint` run; template accessibility findings reported with their success criterion
- [ ] axe test per component, limited to the app's tags, green (a change) or with each failure in the report (an audit)
- [ ] Keyboard and zoom walk done for what changed (a change) or each component (an audit)
- [ ] Audit: platform findings separated; *Not checked* filled in
