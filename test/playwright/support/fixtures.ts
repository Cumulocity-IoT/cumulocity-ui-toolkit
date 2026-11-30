// The ui-sdk fixtures, with `reviewScreenshot` waiting for the web fonts. A frozen run (`--frozen`) needs nothing
// here: since ui-sdk 5.0 a timer's callback runs at the time it was set for, so debounces fire on a standing `Date`.
import { expect, test as base } from '@cumulocity-iot/ui-sdk/playwright';

export { expect };

export const test = base.extend({
  // Web fonts that are still loading render as the fallback font, so the same view differs by a few hundred
  // pixels of glyph edges between two runs: wait for them before the picture.
  reviewScreenshot: async ({ reviewScreenshot, page }, use) => {
    await use(async (name, options) => {
      await page.evaluate(() => document.fonts.ready);
      await reviewScreenshot(name, options);
    });
  },
});
