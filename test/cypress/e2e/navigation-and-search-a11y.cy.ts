/// <reference types="cypress" />
import { checkA11y } from '../support/a11y';

/**
 * Navigation and search — accessibility (WCAG 2.1 AA) on the tenant mock: an axe scan of every
 * state the explorer drawer, its detail panel, the settings drawer and the search palette draw,
 * keyboard operation of the tree, the settings drawer and the palette, and reflow at 320 px.
 */

const NAV_NODE = 'c8y-navigator-node button[data-cy="Tree"]';
const DRAWER = '[data-cy="navigation-and-search--drawer"]';
const TREE = `${DRAWER} cdk-virtual-scroll-viewport[role="tree"]`;
const ROW = '[data-cy="navigation-and-search--row"]';
const FILTER = '[data-cy="navigation-and-search--filter"]';
const PIN = '[data-cy="navigation-and-search--pin"]';
const COG = '[data-cy="navigation-and-search--settings-open"]';
const SETTINGS = '[data-cy="navigation-and-search--settings"]';
const LEVEL = '[data-cy="navigation-and-search--settings-level"]';
const DETAIL = '[data-cy="navigation-and-search--detail"]';
const TRIGGER = 'ps-search-trigger button.main-header-button';
const PALETTE = '[data-cy="asset-search--palette"]';
const INPUT = '[data-cy="asset-search--input"]';
const RESULT = '[data-cy="asset-search--result"]';

/** The first search assembles the corpus before it can answer. */
const CORPUS = { timeout: 30000 };

function openDrawer() {
  cy.visitApp('', { language: 'en', waitFor: NAV_NODE });
  cy.get(NAV_NODE).click();
  cy.get(DRAWER).should('be.visible');
  cy.get(ROW, { timeout: 30000 }).should('have.length.greaterThan', 0);
  cy.get('[data-cy="navigation-and-search--row-count"]').should('have.length.greaterThan', 0);
}

function openSettings(tab: 'general' | 'levels' | 'filter') {
  cy.get(COG).click();
  cy.get(SETTINGS).should('be.visible');
  const tabButton = `[data-cy="navigation-and-search--settings-tab-${tab}"]`;

  // General is the tab the cog opens on
  if (tab !== 'general') cy.get(tabButton).click();
  cy.get(tabButton).should('have.attr', 'aria-selected', 'true');
}

/** Presses Tab (a real key press) until `selector` has the focus, at most `max` times. */
function tabTo(selector: string, max = 40) {
  const step = (left: number): void => {
    cy.document({ log: false }).then((doc) => {
      if (doc.activeElement?.matches(selector)) return;
      if (left === 0) throw new Error(`${selector} is not reachable with Tab`);
      cy.press(Cypress.Keyboard.Keys.TAB);
      step(left - 1);
    });
  };

  step(max);
  cy.focused().should('match', selector);
}

/**
 * Enter on the focused button, as Cypress' typed Enter (keydown and click): `cy.press('Enter')`
 * did not activate a focused button in this suite.
 */
function enterOnFocusedButton() {
  cy.focused().should('match', 'button').type('{enter}');
}

/**
 * A plain Codex `btn-default` takes its text colour from the platform theme
 * (--c8y-btn-default-color-default → --c8y-brand-primary → #119d11 without own branding: 3.58:1
 * on white); the plugin does not override it. Not the plugin's colour, like the link colour
 * allowed in favorites-manager-plugin.cy.ts; to be reported to the Web SDK team.
 */
const BTN_DEFAULT = { rule: 'color-contrast', selector: '.btn.btn-default' };

function openPalette() {
  cy.visitApp('', { language: 'en', waitFor: TRIGGER });
  cy.get(TRIGGER).click();
  cy.get(PALETTE).should('be.visible');
  cy.get(INPUT).should('be.focused');
}

/**
 * At 320 px wide `selector` fits the viewport's width, and closing it with `close` does not
 * make the page narrower: it adds no horizontal scroll. Compared with the page without it,
 * because the shell alone scrolls a few pixels at 320 px (its closed right drawer, the user
 * menu, sits off-canvas): a platform finding. Opened before, at the default width: the Tree
 * entry and the header button are off-canvas or covered at 320 px.
 */
function fitsAt320(selector: string, close: () => void) {
  cy.viewport(320, 800);
  cy.get(selector).should(($el) => {
    const root = $el[0].ownerDocument.documentElement;
    const rect = $el[0].getBoundingClientRect();

    expect(rect.left, 'left edge').to.be.at.least(0);
    expect(rect.right, 'right edge').to.be.at.most(root.clientWidth);
  });
  cy.document()
    .its('documentElement.scrollWidth')
    .then((withIt: number) => {
      close();
      cy.get(selector).should('not.exist');
      cy.document().its('documentElement.scrollWidth').should('be.at.least', withIt);
    });
}

/** Presses Tab (a real key press) until `selector` has the focus, at most `max` times. */
function tabTo(selector: string, max = 40) {
  const step = (left: number): void => {
    cy.document({ log: false }).then((doc) => {
      if (doc.activeElement?.matches(selector)) return;
      if (left === 0) throw new Error(`${selector} is not reachable with Tab`);
      cy.press(Cypress.Keyboard.Keys.TAB);
      step(left - 1);
    });
  };

  step(max);
  cy.focused().should('match', selector);
}

/**
 * Enter on the focused button, as Cypress' typed Enter (keydown and click): `cy.press('Enter')`
 * did not activate a focused button in this suite.
 */
function enterOnFocusedButton() {
  cy.focused().should('match', 'button').type('{enter}');
}

/**
 * A plain Codex `btn-default` takes its text colour from the platform theme
 * (--c8y-btn-default-color-default → --c8y-brand-primary → #119d11 without own branding: 3.58:1
 * on white); the plugin does not override it. Not the plugin's colour, like the link colour
 * allowed in favorites-manager-plugin.cy.ts; to be reported to the Web SDK team.
 */
const BTN_DEFAULT = { rule: 'color-contrast', selector: '.btn.btn-default' };

function openPalette() {
  cy.visitApp('', { language: 'en', waitFor: TRIGGER });
  cy.get(TRIGGER).click();
  cy.get(PALETTE).should('be.visible');
  cy.get(INPUT).should('be.focused');
}

/**
 * Opened at 320 px wide, `selector` fits the viewport's width and adds no horizontal page
 * scroll. Compared with the page without it, because the shell alone scrolls a few pixels at
 * 320 px (its closed right drawer, the user menu, sits off-canvas): a platform finding.
 * `open` runs at the default width (the Tree entry and the header button are off-canvas or
 * covered at 320 px) on the page already visited.
 */
function fitsAt320(selector: string, open: () => void) {
  cy.viewport(320, 800);
  cy.document()
    .its('documentElement.scrollWidth')
    .then((without: number) => {
      cy.viewport(1280, 720);
      open();
      cy.viewport(320, 800);
      cy.get(selector).should(($el) => {
        const root = $el[0].ownerDocument.documentElement;
        const rect = $el[0].getBoundingClientRect();

        expect(rect.left, 'left edge').to.be.at.least(0);
        expect(rect.right, 'right edge').to.be.at.most(root.clientWidth);
        expect(root.scrollWidth, 'page width').to.be.at.most(without);
      });
    });
}

/** Presses Tab (a real key press) until `selector` has the focus, at most `max` times. */
function tabTo(selector: string, max = 40) {
  const step = (left: number): void => {
    cy.document({ log: false }).then((doc) => {
      if (doc.activeElement?.matches(selector)) return;
      if (left === 0) throw new Error(`${selector} is not reachable with Tab`);
      cy.press(Cypress.Keyboard.Keys.TAB);
      step(left - 1);
    });
  };

  step(max);
  cy.focused().should('match', selector);
}

/**
 * Enter on the focused button, as Cypress' typed Enter (keydown and click): `cy.press('Enter')`
 * did not activate a focused button in this suite.
 */
function enterOnFocusedButton() {
  cy.focused().should('match', 'button').type('{enter}');
}

/**
 * A plain Codex `btn-default` takes its text colour from the platform theme
 * (--c8y-btn-default-color-default → --c8y-brand-primary → #119d11 without own branding: 3.58:1
 * on white); the plugin does not override it. Not the plugin's colour, like the link colour
 * allowed in favorites-manager-plugin.cy.ts; to be reported to the Web SDK team.
 */
const BTN_DEFAULT = { rule: 'color-contrast', selector: '.btn.btn-default' };

function openPalette() {
  cy.visitApp('', { language: 'en', waitFor: TRIGGER });
  cy.get(TRIGGER).click();
  cy.get(PALETTE).should('be.visible');
  cy.get(INPUT).should('be.focused');
}

/**
 * At 320 px wide `selector` fits the viewport's width, and closing it with `close` does not
 * make the page narrower: it adds no horizontal scroll. Compared with the page without it,
 * because the shell alone scrolls a few pixels at 320 px (its closed right drawer, the user
 * menu, sits off-canvas): a platform finding.
 */
function fitsAt320(selector: string, close: () => void) {
  cy.viewport(320, 800);
  cy.get(selector).should(($el) => {
    const root = $el[0].ownerDocument.documentElement;
    const rect = $el[0].getBoundingClientRect();

    expect(rect.left, 'left edge').to.be.at.least(0);
    expect(rect.right, 'right edge').to.be.at.most(root.clientWidth);
  });
  cy.document().then((doc) => {
    const withIt = doc.documentElement.scrollWidth;

    close();
    cy.get(selector).should('not.exist');
    cy.document().should((after) => {
      expect(withIt, 'page width with it open').to.be.at.most(after.documentElement.scrollWidth);
    });
  });
}

describe('Navigation and search', () => {
  before(() => {
    cy.getAuth().login();
    cy.request('POST', '/_mock/reset');
  });

  beforeEach(() => {
    // the settings (pinned drawer, selected level) are stored on the user
    cy.request('POST', '/_mock/reset');
    cy.getAuth().login().disableGainsight();
    cy.clearLocalStorage();
  });

  describe('Accessibility (WCAG 2.1 AA)', () => {
    it('explorer drawer with the asset tree', () => {
      openDrawer();

      checkA11y(DRAWER);
    });

    it('explorer drawer with a filter that matches nothing', () => {
      openDrawer();
      cy.get(FILTER).type('zzqqxxyy-no-such-asset');
      cy.get('[data-cy="navigation-and-search--empty"]').should('be.visible');
      cy.get(ROW).should('not.exist');

      checkA11y(DRAWER);
    });

    it('pinned explorer drawer', () => {
      openDrawer();
      cy.get(PIN).click();
      cy.get(PIN).should('have.attr', 'aria-pressed', 'true');
      cy.get(DRAWER).should('have.class', 'ps-drawer--pinned');

      checkA11y(DRAWER);
    });

    it('detail panel of a row', () => {
      openDrawer();
      cy.get(ROW).first().trigger('mouseenter');
      cy.get(DETAIL).should('be.visible');
      cy.get('[data-cy="navigation-and-search--detail-title"]').should('not.be.empty');
      cy.get(`${DETAIL} .btn-default`).should('have.length.greaterThan', 0);

      checkA11y(DETAIL, [BTN_DEFAULT]);
    });

    it('settings drawer, General tab', () => {
      openDrawer();
      openSettings('general');

      checkA11y(SETTINGS);
    });

    it('settings drawer, By level tab with a level selected', () => {
      openDrawer();
      openSettings('levels');
      cy.get(LEVEL).first().click();
      cy.get(LEVEL).first().should('have.attr', 'aria-selected', 'true');
      cy.get('[data-cy="navigation-and-search--settings-rollups"]').should('be.visible');

      checkA11y(SETTINGS, [BTN_DEFAULT]);
    });

    it('settings drawer, Tree filter tab', () => {
      openDrawer();
      openSettings('filter');
      cy.get('[data-cy="navigation-and-search--treefilter-add"]').should('be.visible');

      checkA11y(SETTINGS, [BTN_DEFAULT]);
    });

    it('search palette without a query', () => {
      openPalette();
      cy.get('[data-cy="asset-search--severity"]').should('have.length.greaterThan', 0);
      cy.get('[data-cy="asset-search--facet"]', CORPUS).should('have.length.greaterThan', 0);
      // the sections fade in: scanned mid-animation, axe blends their colours with the page
      cy.get('.ps-search-section').should(($sections) => {
        for (const section of $sections) expect(getComputedStyle(section).opacity).to.equal('1');
      });

      checkA11y(PALETTE);
    });

    it('search palette with results', () => {
      openPalette();
      cy.get(INPUT).type('a');
      cy.get(RESULT, CORPUS).should('have.length.greaterThan', 0);
      cy.get('[data-cy="asset-search--group-label"]').should('have.length.greaterThan', 0);

      checkA11y(PALETTE);
    });

    it('search palette without a match', () => {
      openPalette();
      cy.get(INPUT).type('zzqqxxyy-no-such-thing');
      cy.get('[data-cy="asset-search--empty"]', CORPUS).should('be.visible');

      checkA11y(PALETTE);
    });

    it('operates the tree with the keyboard, and Esc closes only the innermost layer', () => {
      openDrawer();

      // Tab from the filter input reaches the tree; the arrows move the active row, which is
      // announced through aria-activedescendant and drawn with a focus ring.
      cy.get(FILTER).focus();
      tabTo(TREE, 15);
      cy.press(Cypress.Keyboard.Keys.HOME);
      cy.press(Cypress.Keyboard.Keys.DOWN);
      cy.get(TREE)
        .invoke('attr', 'aria-activedescendant')
        .then((id) => {
          expect(id, 'aria-activedescendant').to.match(/^ps-tree-row-/);
          cy.get(`#${id}`).should('match', ROW);
          cy.get(`#${id} .ps-tree-row`)
            .should('have.class', 'ps-tree-row--focused')
            .and(($row) => {
              const style = getComputedStyle($row[0]);

              expect(style.outlineStyle, 'focus ring').to.equal('solid');
              expect(parseFloat(style.outlineWidth), 'focus ring width').to.be.at.least(2);
            });
        });
      cy.focused().should('match', TREE);

      // the first row (a branch) opens and closes with → and ←
      cy.press(Cypress.Keyboard.Keys.HOME);
      cy.get(ROW).first().as('first').should('have.attr', 'aria-expanded');
      cy.get('@first')
        .invoke('attr', 'id')
        .then((id) => cy.get(TREE).should('have.attr', 'aria-activedescendant', id));
      cy.get('@first')
        .invoke('attr', 'aria-expanded')
        .then((expanded) => {
          const open = expanded === 'true';

          cy.press(open ? Cypress.Keyboard.Keys.LEFT : Cypress.Keyboard.Keys.RIGHT);
          cy.get(ROW).first().should('have.attr', 'aria-expanded', String(!open));
          cy.press(open ? Cypress.Keyboard.Keys.RIGHT : Cypress.Keyboard.Keys.LEFT);
          cy.get(ROW).first().should('have.attr', 'aria-expanded', String(open));
        });

      // Enter opens the active row's asset; the drawer stays
      cy.press(Cypress.Keyboard.Keys.ENTER);
      cy.location('hash').should('match', /#\/(group|device)\//);
      cy.get(DRAWER).should('be.visible');

      // the settings cog is reached with Tab and opened with Enter; Esc closes the settings
      // drawer, not the explorer drawer under it
      cy.get(TREE).focus();
      tabTo(COG, 10);
      enterOnFocusedButton();
      cy.get(SETTINGS).should('be.visible');
      // the focus moves into the settings drawer, to its open tab
      cy.focused().should('have.attr', 'data-cy', 'navigation-and-search--settings-tab-general');
      cy.press(Cypress.Keyboard.Keys.ESC);
      cy.get(SETTINGS).should('not.exist');
      cy.get(DRAWER).should('be.visible');
      cy.focused().should('match', COG);
    });

    it('closes the search palette with Esc and returns the focus to the trigger', () => {
      cy.visitApp('', { language: 'en', waitFor: TRIGGER });
      tabTo(TRIGGER, 60);
      enterOnFocusedButton();
      cy.get(PALETTE).should('be.visible');
      cy.get(INPUT).should('be.focused');

      cy.press(Cypress.Keyboard.Keys.ESC);
      cy.get(PALETTE).should('not.exist');
      cy.focused().should('match', TRIGGER);
    });

    it('has no horizontal page scroll at 320 px wide with the drawer open', () => {
      openDrawer();

      // closed with Esc in the tree
      fitsAt320(DRAWER, () => {
        cy.get(TREE).focus();
        cy.press(Cypress.Keyboard.Keys.ESC);
      });
    });

    it('has no horizontal page scroll at 320 px wide with the palette open', () => {
      openPalette();
      cy.get(INPUT).type('a');
      cy.get(RESULT, CORPUS).should('have.length.greaterThan', 0);

      // Esc clears the query, then closes
      fitsAt320(PALETTE, () => {
        cy.get(INPUT).type('{esc}');
        cy.get(INPUT).type('{esc}');
      });
    });
  });
});
