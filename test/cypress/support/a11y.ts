/// <reference types="cypress" />
/// <reference types="cypress-axe" />
// axe-core scans (cypress-axe), as in the ui-sdk skill `checking-accessibility`
// (node_modules/@cumulocity-iot/ui-sdk/dist/skills/checking-accessibility/SKILL.md).
import { waitForAnimations } from './animations';

/** WCAG 2.1 level A and AA: the level Cumulocity aims for. */
export const WCAG_21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Relative to the Cypress project root (test/). cypress-axe's default comes from require.resolve
 * at bundle time and points one directory too high in this pnpm workspace.
 */
const AXE_CORE_PATH = 'node_modules/axe-core/axe.min.js';

/** A finding of the platform, not of the plugin: `rule` is not reported for elements matching `selector`. */
export interface A11yAllowance {
  rule: string;
  selector: string;
}

/**
 * Fails with the violations as readable lines (rule, impact, element). Scans only `selector`:
 * the plugin's own component, because the shell around it is the platform's. Call it after the
 * component has rendered its data, and after every full page load (it injects axe into the page).
 * It scans the resting state: it first waits for the animations and transitions of the scanned
 * elements to end (waitForAnimations), so a test needs no wait of its own for a fade-in. axe
 * measures colors at one instant: during a fade (a modal, a Leaflet popup, `animated fadeIn`) it
 * blends the text with what is behind it and reports contrasts that no state of the component
 * has, different ones on each run.
 *
 * `allow` skips one rule, only on the elements that match its selector, e.g. a platform default
 * color the plugin must not override. Every allowance needs a comment at the call site saying why.
 */
export function checkA11y(selector: string, allow: A11yAllowance[] = []): void {
  const allowed = (rule: string, target: unknown[]): boolean =>
    target.length === 1 &&
    typeof target[0] === 'string' &&
    allow.some((a) => a.rule === rule && cy.$$(target[0] as string).is(a.selector));

  waitForAnimations(selector);
  cy.injectAxe({ axeCorePath: AXE_CORE_PATH });
  cy.checkA11y(
    selector,
    { runOnly: { type: 'tag', values: WCAG_21_AA } },
    (violations) => {
      const lines = violations.flatMap((v) =>
        v.nodes
          .filter((n) => !allowed(v.id, n.target))
          .map(
            (n) =>
              `${v.id} (${v.impact}): ${v.help} at ${n.target.join(' ')}. ` +
              // e.g. "Element has insufficient color contrast of 2.9 (foreground color: …)"
              (n.failureSummary ?? '').replace(/\s+/g, ' ').trim()
          )
      );

      expect(lines, `axe violations:\n${lines.join('\n')}\n`).to.deep.equal([]);
    },
    // With allowances the check above decides: cypress-axe's own count would include them.
    allow.length > 0
  );
}
