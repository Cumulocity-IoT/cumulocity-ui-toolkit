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
