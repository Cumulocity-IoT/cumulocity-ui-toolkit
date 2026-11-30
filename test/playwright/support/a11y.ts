// axe-core scans for WCAG 2.1 AA, the level Cumulocity aims for (`checking-accessibility` skill of the ui-sdk).
// A scan covers only the plugin's own component: the shell around it is the platform's, and its findings would
// fail the suite for good. A modal or the widget configuration is rendered outside the view's tag: scan it by its
// own tag while it is open.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG_21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Colors of the shell's theme that fail a contrast check where the platform's own classes use them: such a finding
 * is the platform's (report it to Cumulocity), not the plugin's, and is listed as an `a11y-platform` annotation
 * instead of failing the test. Seen with the cockpit of Web SDK 1024.21 (4.5:1 is required):
 * - `#119d11`, `--c8y-brand-primary` (`--c8y-palette-green-40`): as text of links, `btn-default`, `btn-link`, `btn-clean` and
 *   `text-primary`, and as background of `btn-primary`, it reaches 3.58:1 with white;
 * - `#71a112`, `--c8y-palette-status-success`: `text-success` reaches 3.08:1 on white.
 *
 * The color alone does not make a finding the platform's: the element (or an ancestor it inherits the color from)
 * has to carry one of the platform's classes for that role. A plugin's own class that puts text on a brand-colored
 * background, or the brand color on its own tinted card, is the plugin's to fix.
 */
const PLATFORM_COLORS = new Set(['#119d11', '#71a112']);
const PLATFORM_TEXT = 'a, .btn-default, .btn-link, .btn-clean, .text-primary, .text-success';
const PLATFORM_BACKGROUND = '.btn-primary';

/**
 * Findings inside a Web SDK component the plugin renders, which the plugin cannot change: listed as `a11y-platform`
 * annotations like the theme colors. `c8y-data-grid` puts its sort button inside the column header's own button
 * (`nested-interactive`).
 */
const PLATFORM_FINDINGS: Array<{ rule: string; target: RegExp }> = [
  { rule: 'nested-interactive', target: /data-grid--header-btn/ },
];

interface ContrastData {
  fgColor?: string;
  bgColor?: string;
}

/**
 * For a contrast failure in a color of the shell's theme: the selector of the platform's classes that use the color
 * in that role (text or background). `undefined` for any other finding.
 */
function platformContrastClasses(
  ruleId: string,
  node: { any: Array<{ data: unknown }> }
): string | undefined {
  if (ruleId !== 'color-contrast') return undefined;

  for (const { data } of node.any) {
    const { fgColor, bgColor } = (data ?? {}) as ContrastData;

    if (PLATFORM_COLORS.has(fgColor?.toLowerCase() ?? '')) return PLATFORM_TEXT;
    if (PLATFORM_COLORS.has(bgColor?.toLowerCase() ?? '')) return PLATFORM_BACKGROUND;
  }

  return undefined;
}

/** True when the element axe reported, or an ancestor of it, matches `classes`. */
async function withinClasses(page: Page, target: unknown[], classes: string): Promise<boolean> {
  // a nested target is an element inside a shadow root or a frame: not how the shell renders a plugin
  if (target.length !== 1 || typeof target[0] !== 'string') return false;

  // One look at the page as it is, not a locator: a locator waits for an element that re-rendered or closed since
  // the scan (a live row, a popover) until the test times out. An element that is gone counts as the plugin's.
  return page
    .evaluate(
      ([selector, platform]) => document.querySelector(selector)?.closest(platform) != null,
      [target[0], classes] as const
    )
    .catch(() => false);
}

/**
 * The WCAG 2.1 AA violations inside `selector` as readable lines (rule, impact, help, element), for
 * `expect(await a11yViolations(page, 'my-widget')).toEqual([])`. What axe cannot decide (contrast over an image or
 * gradient) is listed as an `a11y-incomplete` annotation of the test, to check by hand; a contrast failure of a
 * platform class in a color of the shell's theme, or a finding inside a Web SDK component, as an `a11y-platform`
 * annotation (see `PLATFORM_COLORS`, `PLATFORM_FINDINGS`).
 * @param page - The page with the component rendered and its data loaded
 * @param selector - The component's tag (or a CSS selector of it)
 * @param disableRules - Rules wrong for this component, each with a comment at the call site why
 */
export async function a11yViolations(
  page: Page,
  selector: string,
  disableRules: string[] = []
): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .include(selector)
    .withTags(WCAG_21_AA)
    .disableRules(disableRules)
    .analyze();

  if (result.incomplete.length > 0) {
    test.info().annotations.push({
      type: 'a11y-incomplete',
      description: `${selector}: ${result.incomplete.map((i) => i.id).join(', ')}`,
    });
  }

  const lines: string[] = [];

  for (const v of result.violations) {
    for (const n of v.nodes) {
      // what axe measured, e.g. the contrast ratio and the two colors
      const detail = [...n.any, ...n.all, ...n.none].map((check) => check.message).join('; ');
      const line = `${v.id} (${v.impact}): ${v.help} at ${n.target.join(' ')}${detail ? ` (${detail})` : ''}`;

      const platformComponent = PLATFORM_FINDINGS.some(
        ({ rule, target }) => rule === v.id && target.test(n.target.join(' '))
      );

      const platformClasses = platformContrastClasses(v.id, n);
      const platformContrast =
        platformClasses !== undefined && (await withinClasses(page, n.target, platformClasses));

      if (platformComponent || platformContrast) {
        test.info().annotations.push({ type: 'a11y-platform', description: line });
      } else {
        lines.push(line);
      }
    }
  }

  return lines;
}

/**
 * Asserts that the component has no WCAG 2.1 AA violations, as its own step in the report. Call it where the test
 * takes the view's `reviewScreenshot`: the data has rendered, and the state is the one a reviewer sees.
 * @param page - The page with the component rendered
 * @param selector - The component's tag (or a CSS selector of it)
 * @param disableRules - Rules wrong for this component, each with a comment at the call site why
 */
export async function expectAccessible(
  page: Page,
  selector: string,
  disableRules: string[] = []
): Promise<void> {
  await test.step(`accessibility (WCAG 2.1 AA): ${selector}`, async () => {
    expect(await a11yViolations(page, selector, disableRules)).toEqual([]);
  });
}
