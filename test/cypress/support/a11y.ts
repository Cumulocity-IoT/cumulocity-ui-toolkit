/// <reference types="cypress" />
/// <reference types="cypress-axe" />
// axe-core scans (cypress-axe), as in the ui-sdk skill `checking-accessibility`
// (node_modules/@cumulocity-iot/ui-sdk/dist/skills/checking-accessibility/SKILL.md).

/** WCAG 2.1 level A and AA: the level Cumulocity aims for. */
export const WCAG_21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Relative to the Cypress project root (test/). cypress-axe's default comes from require.resolve
 * at bundle time and points one directory too high in this pnpm workspace.
 */
const AXE_CORE_PATH = 'node_modules/axe-core/axe.min.js';

/**
 * Fails with the violations as readable lines (rule, impact, element). Scans only `selector`:
 * the plugin's own component, because the shell around it is the platform's. Call it after the
 * component has rendered its data, and after every full page load (it injects axe into the page).
 */
export function checkA11y(selector: string): void {
  cy.injectAxe({ axeCorePath: AXE_CORE_PATH });
  cy.checkA11y(selector, { runOnly: { type: 'tag', values: WCAG_21_AA } }, (violations) => {
    const lines = violations.flatMap((v) =>
      v.nodes.map(
        (n) =>
          `${v.id} (${v.impact}): ${v.help} at ${n.target.join(' ')}. ` +
          // e.g. "Element has insufficient color contrast of 2.9 (foreground color: …)"
          (n.failureSummary ?? '').replace(/\s+/g, ' ').trim()
      )
    );

    expect(lines).to.deep.equal([]);
  });
}
