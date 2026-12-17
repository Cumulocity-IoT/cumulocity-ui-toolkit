/// <reference types="cypress" />
// Layout checks for dashboard widgets: a widget adapts to the size of its tile.

function describeElement(el: Element): string {
  const classes = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : '';

  return `${el.tagName.toLowerCase()}${classes}`;
}

/**
 * Fails when the content of `widget` does not fit its dashboard tile (`c8y-dashboard-child`): an element
 * that scrolls its content, or one that reaches past the tile's bottom or right edge and is cut off.
 * Hidden elements do not count. Call it once the widget has rendered its data.
 */
export function expectFitsTile(widget: string): void {
  cy.get(widget).should(($widget) => {
    const tile = $widget.closest('c8y-dashboard-child')[0].getBoundingClientRect();
    const problems = new Set<string>();

    $widget
      .find('*')
      .addBack()
      .each((_, el) => {
        const style = getComputedStyle(el);

        if (style.display === 'none' || style.visibility === 'hidden') {
          return;
        }
        if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
          problems.add(`scrolls: ${describeElement(el)}`);
        }
        const rect = el.getBoundingClientRect();

        if (rect.width > 0 && rect.height > 0 && (rect.bottom > tile.bottom + 1 || rect.right > tile.right + 1)) {
          problems.add(`cut off: ${describeElement(el)}`);
        }
      });

    expect([...problems], `content of ${widget} that does not fit its ${Math.round(tile.width)}×${Math.round(tile.height)} tile`).to.deep.equal([]);
  });
}

/**
 * Fails when a text of the SVG chart in `chart` is cut off by the chart's edge or overlaps another text,
 * e.g. axis labels printed over each other in a small tile. Needs a chart drawn as SVG (ECharts
 * `renderer: 'svg'`): a canvas has no text to measure.
 */
export function expectReadableChartText(chart: string): void {
  cy.get(`${chart} svg`).should(($svg) => {
    const bounds = $svg[0].getBoundingClientRect();
    const texts = $svg
      .find('text')
      .toArray()
      .filter((el) => getComputedStyle(el).display !== 'none' && el.getAttribute('opacity') !== '0')
      .map((el) => ({ text: el.textContent ?? '', rect: el.getBoundingClientRect() }))
      .filter(({ text, rect }) => text.trim() && rect.width > 0);
    const problems: string[] = [];

    texts.forEach(({ text, rect }, i) => {
      // half a pixel: a label that sticks out by one pixel already loses the bottom of its glyphs
      if (rect.top < bounds.top - 0.5 || rect.bottom > bounds.bottom + 0.5 || rect.left < bounds.left - 0.5 || rect.right > bounds.right + 0.5) {
        problems.push(`cut off: "${text}"`);
      }
      texts.slice(i + 1).forEach((other) => {
        const r = other.rect;

        if (rect.left < r.right - 1 && r.left < rect.right - 1 && rect.top < r.bottom - 1 && r.top < rect.bottom - 1) {
          problems.push(`overlap: "${text}" / "${other.text}"`);
        }
      });
    });

    expect(problems, `chart text in ${chart}`).to.deep.equal([]);
  });
}

/**
 * Fails when the widget in the preview of the widget configuration (`c8y-widget-preview`) has no height or
 * does not fit the tile the preview gives it. A widget sized by `height: 100%` with size containment would
 * collapse to 0 px in a parent without a definite height. Call it once the preview has rendered its data.
 */
export function expectFitsPreview(widget: string): void {
  const preview = `c8y-widget-preview ${widget}`;

  cy.get(preview).should(($widget) => {
    const tile = $widget.closest('c8y-dashboard-child')[0].getBoundingClientRect();

    expect($widget[0].getBoundingClientRect().height, `height of ${preview}`).to.be.greaterThan(tile.height / 2);
  });
  expectFitsTile(preview);
}
