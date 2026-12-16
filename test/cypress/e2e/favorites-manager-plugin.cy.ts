/// <reference types="cypress" />
import { checkA11y } from '../support/a11y';

/**
 * Favorites Manager e2e — runs against the tenant mock (windy-dev world).
 *
 * Features:
 *  - navigator node "Favorites" → /favorites route with a data grid of favorites
 *  - empty state when the current user has no favorites
 *  - action-bar button on device / group / asset context to add / remove a favorite
 *    (persisted in `customProperties.favorites` of the current user via PUT /user/currentUser)
 *  - error alerts when persisting fails
 */

const ACTION_BUTTON = '[data-cy="favorites-action-button"]';
const NAV_NODE = 'c8y-navigator-node button[data-cy="favorites.title"]';

interface MO {
  id: string;
  name: string;
}

/** Overrides the favorites of the current user in GET /user/currentUser responses. */
function interceptCurrentUser(favorites?: string[]): void {
  cy.intercept('GET', '**/user/currentUser*', (req) => {
    req.continue((res) => {
      if (favorites !== undefined && res.body) {
        res.body.customProperties = { ...(res.body.customProperties || {}), favorites };
      }
    });
  }).as('getCurrentUser');
}

function firstOf(fragment: string): Cypress.Chainable<MO> {
  return cy
    .request(`/inventory/managedObjects?fragmentType=${fragment}&pageSize=1`)
    .then((res) => res.body.managedObjects[0] as MO);
}

describe('Favorites Manager', () => {
  let device: MO;
  let group: MO;

  before(() => {
    cy.getAuth().login();
    cy.request('POST', '/_mock/reset');
    firstOf('c8y_IsDevice').then((mo) => (device = mo));
    firstOf('c8y_IsDeviceGroup').then((mo) => (group = mo));
  });

  beforeEach(() => {
    cy.getAuth().login().disableGainsight();
  });

  it('opens the favorites list from the navigator and shows the empty state', () => {
    interceptCurrentUser([]);
    cy.visitApp('', { language: 'en', waitFor: '#navigator' });

    cy.get(NAV_NODE, { timeout: 60000 }).should('be.visible').contains('Favorites').click();

    cy.location('hash').should('contain', '/favorites');
    cy.get('c8y-favorites-manager').should('be.visible');
    cy.get('[data-cy="favorites-empty-state"]')
      .should('be.visible')
      .and('contain', 'No favorites to display.');
  });

  it('lists the favorites of the current user in the grid', () => {
    interceptCurrentUser([device.id, group.id]);
    cy.intercept('GET', '**/inventory/managedObjects?query=*id%20eq*withParents=true*').as('getFavorites');

    cy.visitApp('favorites', { language: 'en', waitFor: 'c8y-favorites-manager' });

    cy.wait('@getFavorites').its('request.url').then(decodeURIComponent).should('include', device.id).and('include', group.id);
    cy.get('td[data-cy="data-grid--Name"]').should('have.length', 2);
    cy.get('td[data-cy="data-grid--Name"]').should('contain', device.name).and('contain', group.name);
    cy.get('[data-cy="favorites-empty-state"]').should('not.exist');
  });

  it('adds a device to favorites from the action bar and removes it again', () => {
    interceptCurrentUser([]);
    cy.intercept('PUT', '**/user/currentUser*').as('updateCurrentUser');

    cy.visitApp(`device/${device.id}`, { language: 'en', waitFor: ACTION_BUTTON, timeout: 60000 });
    cy.get(ACTION_BUTTON).should('contain', 'Add to favorites').find('i.dlt-c8y-icon-star-outline');

    cy.get(ACTION_BUTTON).click();
    cy.wait('@updateCurrentUser')
      .its('request.body.customProperties.favorites')
      .should('deep.equal', [device.id]);
    cy.get(ACTION_BUTTON).should('contain', 'Remove from favorites').find('i.dlt-c8y-icon-star');

    // the next GET returns the persisted state (favorite set) – stop overriding it
    interceptCurrentUser(undefined);
    cy.get(ACTION_BUTTON).click();
    cy.wait('@updateCurrentUser')
      .its('request.body.customProperties.favorites')
      .should('deep.equal', []);
    cy.get(ACTION_BUTTON).should('contain', 'Add to favorites');
  });

  it('shows the favorite state of an already favorited group', () => {
    interceptCurrentUser([group.id]);

    cy.visitApp(`group/${group.id}`, { language: 'en', waitFor: ACTION_BUTTON, timeout: 60000 });
    cy.get(ACTION_BUTTON).should('contain', 'Remove from favorites').find('i.dlt-c8y-icon-star');
  });

  it('shows an error alert and keeps the state when saving fails', () => {
    interceptCurrentUser([]);
    cy.intercept('PUT', '**/user/currentUser*', { statusCode: 500, body: {} }).as('updateFail');

    cy.visitApp(`device/${device.id}`, { language: 'en', waitFor: ACTION_BUTTON, timeout: 60000 });
    cy.get(ACTION_BUTTON).click();
    cy.wait('@updateFail');

    cy.get('c8y-alert-outlet .alert-danger')
      .should('be.visible')
      .and('contain', 'Could not add this item to your favorites.');
    cy.get(ACTION_BUTTON).should('contain', 'Add to favorites');
  });

  describe('Accessibility (WCAG 2.1 AA)', () => {
    const LIST = 'c8y-favorites-manager';

    function visitList(favorites: string[]): void {
      interceptCurrentUser(favorites);
      cy.visitApp('favorites', { language: 'en', waitFor: LIST });
    }

    it('empty favorites list', () => {
      visitList([]);
      cy.get('[data-cy="favorites-empty-state"]').should('be.visible');
      // the Alarms column stays, without a control nested in its header button
      cy.get(`${LIST} [data-cy="data-grid--header-btn--Alarms"]`)
        .should('be.visible')
        .and('contain', 'Alarms')
        .find('button, a, [tabindex]')
        .should('not.exist');

      checkA11y(LIST);
    });

    it('favorites list with a device and a group', () => {
      visitList([device.id, group.id]);
      cy.get('td[data-cy="data-grid--Name"]').should('have.length', 2);
      cy.get('c8y-name-cell-renderer a').should('have.length', 2);
      // the Alarms column still renders a cell per row, and its header keeps the grid's sort button
      cy.get(`${LIST} td[data-cy="data-grid--Alarms"]`).should('have.length', 2);
      cy.get(`${LIST} button[data-cy="data-grid--header-btn--Alarms"]`)
        .should('be.visible')
        .closest('th')
        .find('button[data-cy="change-sort-order"]')
        .should('exist');

      // The Name link has the Codex default link color: --c8y-link-color → --c8y-brand-primary →
      // --c8y-palette-green-40 (#119d11 on white: 3.58:1), which applies when the tenant has no own
      // branding. It is not the plugin's color; to be reported to the Web SDK team.
      checkA11y(LIST, [{ rule: 'color-contrast', selector: 'c8y-name-cell-renderer a' }]);

      // the Alarms header button still opens the grid's filter form (the menu is attached to body)
      cy.get('[data-cy="c8y-data-grid--c8y-filtering-form-renderer"]').should('not.exist');
      cy.get(`${LIST} button[data-cy="data-grid--header-btn--Alarms"]`).click();
      cy.get(`${LIST} button[data-cy="data-grid--header-btn--Alarms"]`).should(
        'have.attr',
        'aria-expanded',
        'true'
      );
      cy.get('[data-cy="c8y-data-grid--c8y-filtering-form-renderer"]').should('be.visible');
    });

    function checkActionButton(label: string): void {
      cy.get(ACTION_BUTTON).should('contain', label);
      // the icon is decorative: the visible label is the button's name
      cy.get(ACTION_BUTTON).find('i').should('have.attr', 'aria-hidden', 'true');
      cy.get(ACTION_BUTTON).should('not.have.attr', 'aria-label');

      checkA11y(ACTION_BUTTON);
    }

    it('action-bar button to add a device', () => {
      interceptCurrentUser([]);
      cy.visitApp(`device/${device.id}`, { language: 'en', waitFor: ACTION_BUTTON, timeout: 60000 });

      checkActionButton('Add to favorites');
    });

    it('action-bar button to remove a favorited group', () => {
      interceptCurrentUser([group.id]);
      cy.visitApp(`group/${group.id}`, { language: 'en', waitFor: ACTION_BUTTON, timeout: 60000 });

      checkActionButton('Remove from favorites');
    });

    it('toggles the favorite with the keyboard and keeps the focus on the button', () => {
      interceptCurrentUser([]);
      cy.intercept('PUT', '**/user/currentUser*').as('updateCurrentUser');
      cy.visitApp(`device/${device.id}`, { language: 'en', waitFor: ACTION_BUTTON, timeout: 60000 });

      cy.get(ACTION_BUTTON).should('not.have.attr', 'tabindex', '-1').focus();
      cy.focused().should('have.attr', 'data-cy', 'favorites-action-button').type('{enter}');

      cy.wait('@updateCurrentUser')
        .its('request.body.customProperties.favorites')
        .should('deep.equal', [device.id]);
      cy.get(ACTION_BUTTON).should('contain', 'Remove from favorites');
      cy.focused().should('have.attr', 'data-cy', 'favorites-action-button');
    });

    it('has no horizontal page scroll at 320 px wide', () => {
      cy.viewport(320, 800);
      visitList([device.id, group.id]);
      cy.get('td[data-cy="data-grid--Name"]').should('have.length', 2);

      cy.document().should((doc) => {
        const root = doc.documentElement;
        expect(root.scrollWidth, 'page width').to.be.at.most(root.clientWidth);
      });
    });
  });

  // Not covered: the "Could not load your favorites." path. Failing GET /user/currentUser
  // also breaks the cockpit shell bootstrap, so the action bar never renders on the mock.
});
