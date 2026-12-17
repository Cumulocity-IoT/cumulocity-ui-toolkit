/// <reference types="cypress" />
import { IManagedObject } from '@c8y/client';
import {
  openWidgetForEditing,
  saveWidgetAndDashboard,
} from '@cumulocity-iot/ui-sdk/cypress';
import { checkA11y } from '../support/a11y';

const WIDGET_ID = 'ps.query-grid';
const WIDGET = 'ps-query-grid-widget';
const GRID_CELL = `${WIDGET} td[data-cy="data-grid--Name"]`;
const FILTER_FORM = 'c8y-base-filtering-form-renderer';

/** Unique per run: the mock starts from the same world for every plugin run. */
const RUN = Date.now();
const PUMP_TYPE = `e2e_Pump_${RUN}`;
const BULK_TYPE = `e2e_Bulk_${RUN}`;

const PUMPS = [
  { name: 'Pump A', status: 'running', level: 92 },
  { name: 'Pump B', status: 'stopped', level: 15 },
  { name: 'Pump C', status: 'running', level: 48 },
  { name: 'Pump D', status: 'maintenance', level: 7 },
  { name: 'Pump E', status: 'running', level: 66 },
];

function columns() {
  return [
    {
      id: 'name',
      header: 'Name',
      path: ['name'],
      type: 'link',
      config: { route: '#/device/{id}' },
      sortable: true,
      searchable: true,
      filter: { type: 'text', config: {} },
    },
    {
      id: 'status',
      header: 'Status',
      path: ['e2e_Status'],
      type: 'badge',
      config: {
        values: [
          { value: 'running', label: 'Running', tone: 'success' },
          { value: 'stopped', label: 'Stopped', tone: 'danger' },
          { value: 'maintenance', label: 'Maintenance', tone: 'warning' },
        ],
        otherTone: 'default',
      },
      sortable: true,
      searchable: false,
      filter: { type: 'select', config: { fromColumn: true } },
    },
    {
      id: 'level',
      header: 'Level',
      path: ['e2e_Level', 'value'],
      type: 'progress',
      config: { min: 0, max: 100, unit: '%', warning: 30, danger: 10, critical: 'low' },
      sortable: true,
      searchable: false,
      filter: { type: 'range', config: { unit: '%' } },
    },
    {
      id: 'summary',
      header: 'Summary',
      path: ['e2e_Level', 'value'],
      type: 'template',
      config: { template: '{e2e_Status|upper} · {e2e_Level.value|number:1} %' },
      sortable: false,
      searchable: false,
    },
  ];
}

function gridConfig(group: IManagedObject, overrides: Record<string, unknown> = {}) {
  return {
    configVersion: 1,
    baseQuery: `type eq '${PUMP_TYPE}'`,
    assetScope: 'children',
    pageSize: 25,
    refreshInterval: 0,
    showSearch: true,
    device: { id: group.id, name: group.name },
    columns: columns(),
    ...overrides,
  };
}

/**
 * A dashboard of its own per test: the grid keeps filters and sorting per user and widget
 * id, so a fresh widget id starts every test without them.
 */
function visitDashboard(group: IManagedObject, config: Record<string, unknown>, waitFor = GRID_CELL) {
  const childId = `qg${Date.now()}`;

  cy.c8yclient((c) =>
    c.inventory.create({
      name: 'Query grid dashboard',
      c8y_Dashboard: {
        name: 'Query grid',
        icon: 'th',
        priority: 10000,
        children: {
          [childId]: {
            id: childId,
            componentId: WIDGET_ID,
            name: WIDGET_ID,
            title: 'Pumps',
            config,
            _x: 0,
            _y: 0,
            _width: 24,
            _height: 8,
          },
        },
      },
      [`c8y_Dashboard!group!${group.id}`]: {},
    })
  ).then((res) =>
    cy.visitApp(`group/${group.id}/dashboard/${(res.body as IManagedObject).id}`, {
      language: 'en',
      waitFor,
    })
  );
}

/** The grid's page request (the counts ask for one row with `withTotalPages=true`). */
function interceptPages(): void {
  cy.intercept({
    method: 'GET',
    pathname: '/inventory/managedObjects',
    query: { withTotalPages: 'false' },
  }).as('page');
}

/** Retries until the grid shows exactly these names (it redraws after each request). */
function expectNames(expected: string[]): void {
  cy.get(GRID_CELL).should(($cells) => {
    expect([...$cells].map((c) => c.innerText.trim())).to.deep.equal(expected);
  });
}

function openFilter(header: string): void {
  cy.get(`${WIDGET} button[data-cy="data-grid--header-btn--${header}"]`).click();
  cy.get(FILTER_FORM).should('be.visible');
}

function applyFilter(): void {
  cy.get(`${FILTER_FORM} [data-cy="c8y-base-filtering-form-renderer--filter-apply"]`).click();
}

describe('Query grid widget', () => {
  let group: IManagedObject;
  let valve: IManagedObject;
  let bulkGroup: IManagedObject;

  before(() => {
    cy.getAuth().login();
    cy.c8yclient((c) =>
      c.inventory.create({ name: `Pump station ${RUN}`, type: 'c8y_DeviceGroup', c8y_IsDeviceGroup: {} })
    ).then((res) => {
      group = res.body as IManagedObject;

      PUMPS.forEach((p) =>
        cy
          .createDevice({
            name: p.name,
            type: PUMP_TYPE,
            e2e_Status: p.status,
            e2e_Level: { value: p.level, unit: '%' },
          })
          .then((d) => cy.c8yclient((c) => c.inventory.childAssetsAdd(d.id, group.id)))
      );
      // in the group, but not of the base query's type
      cy.createDevice({ name: 'Valve X', type: `e2e_Valve_${RUN}`, e2e_Status: 'running' }).then((d) => {
        valve = d;
        cy.c8yclient((c) => c.inventory.childAssetsAdd(d.id, group.id));
      });
    });

    cy.c8yclient((c) =>
      c.inventory.create({ name: `Bulk ${RUN}`, type: 'c8y_DeviceGroup', c8y_IsDeviceGroup: {} })
    ).then((res) => {
      bulkGroup = res.body as IManagedObject;

      for (let i = 1; i <= 27; i++) {
        cy.createDevice({
          name: `Unit ${String(i).padStart(2, '0')}`,
          type: BULK_TYPE,
          e2e_Status: 'running',
          e2e_Level: { value: i, unit: '%' },
        });
      }
    });
  });

  beforeEach(() => {
    cy.getAuth().login().disableGainsight();
  });

  it('lists the rows of the base query with badges, progress bars, templates and links', () => {
    interceptPages();
    visitDashboard(group, gridConfig(group));

    cy.wait('@page')
      .its('request.query.query')
      .should('contain', `type eq '${PUMP_TYPE}'`)
      .and('contain', `bygroupid(${group.id})`);

    expectNames(PUMPS.map((p) => p.name));
    cy.get(WIDGET).should('not.contain.text', valve.name);

    cy.get(`${WIDGET} td[data-cy="data-grid--Status"] .label`)
      .first()
      .should('have.text', 'Running')
      .and('have.class', 'label-success');
    cy.get(`${WIDGET} td[data-cy="data-grid--Level"] [role="progressbar"]`)
      .eq(3)
      .should('have.attr', 'aria-valuenow', '7');
    cy.get(`${WIDGET} td[data-cy="data-grid--Level"] .progress-bar`).eq(3).should('have.class', 'progress-bar-danger');
    cy.get(`${WIDGET} td[data-cy="data-grid--Summary"]`).first().should('contain.text', 'RUNNING · 92.0 %');
    cy.get(`${WIDGET} td[data-cy="data-grid--Name"] a`)
      .first()
      .should('have.attr', 'href')
      .and('match', /^#\/device\/\d+$/);
  });

  it('filters on the server with a select of the badge values', () => {
    interceptPages();
    visitDashboard(group, gridConfig(group));
    cy.wait('@page');

    openFilter('Status');
    cy.contains(`${FILTER_FORM} label`, 'Stopped').click();
    cy.contains(`${FILTER_FORM} label`, 'Maintenance').click();
    applyFilter();

    cy.wait('@page')
      .its('request.query.query')
      .should('contain', "(e2e_Status eq 'stopped') or (e2e_Status eq 'maintenance')")
      .and('contain', `type eq '${PUMP_TYPE}'`);
    expectNames(['Pump B', 'Pump D']);
  });

  it('filters a nested number with a range', () => {
    interceptPages();
    visitDashboard(group, gridConfig(group));
    cy.wait('@page');

    openFilter('Level');
    cy.get(`${FILTER_FORM} input[type="number"]`).first().type('50');
    applyFilter();

    cy.wait('@page').its('request.query.query').should('contain', 'e2e_Level.value ge 50f');
    expectNames(['Pump A', 'Pump E']);
  });

  it('sorts on the server by the column property', () => {
    interceptPages();
    visitDashboard(group, gridConfig(group));
    cy.wait('@page');

    cy.get(`${WIDGET} button[data-cy="data-grid--header-btn--Level"]`)
      .parents('th')
      .find('[data-cy="change-sort-order"]')
      .click();

    cy.wait('@page').its('request.query.query').should('contain', '$orderby=e2e_Level.value asc');
    expectNames(['Pump D', 'Pump B', 'Pump C', 'Pump E', 'Pump A']);
  });

  it('pages on the server', () => {
    interceptPages();
    visitDashboard(
      bulkGroup,
      gridConfig(bulkGroup, { baseQuery: `type eq '${BULK_TYPE}'`, assetScope: 'none' })
    );
    cy.wait('@page').its('request.query.pageSize').should('equal', '25');
    cy.get(GRID_CELL).should('have.length', 25);

    cy.get(`${WIDGET} .pagination li.pagination-next a`).click();

    cy.wait('@page').its('request.query.currentPage').should('equal', '2');
    cy.get(GRID_CELL).should('have.length', 2);
  });

  it('T4 query injection (OWASP API8): a filter value cannot widen the base query', () => {
    interceptPages();
    visitDashboard(group, gridConfig(group));
    cy.wait('@page');

    openFilter('Name');
    cy.get(`${FILTER_FORM} input`).first().type("') or (has(c8y_IsDevice)", { parseSpecialCharSequences: false });
    applyFilter();

    // the quote stays inside the string literal: no row matches, none outside the base is added
    cy.wait('@page')
      .its('request.query.query')
      .should('contain', "name eq '*'') or (has(c8y_IsDevice)*'");
    cy.get(GRID_CELL).should('not.exist');
    cy.get(WIDGET).should('not.contain.text', valve.name);
  });

  it('T7 (OWASP API1): rejects a configuration written via the API that breaks a rule', () => {
    interceptPages();
    const broken = gridConfig(group);

    (broken.columns as { path: string[] }[])[0].path = ["name') or (has(c8y_IsDevice)"];
    visitDashboard(group, broken, `${WIDGET} [data-cy="query-grid--config-errors"]`);

    cy.get(`${WIDGET} [data-cy="query-grid--config-errors"]`).should('contain.text', 'invalid property path');
    cy.get('@page.all').should('have.length', 0);
  });

  it('edits a column in the configuration', () => {
    interceptPages();
    visitDashboard(group, gridConfig(group));
    cy.wait('@page');

    openWidgetForEditing();
    cy.get('ps-query-grid-config').should('be.visible');
    cy.get('[data-cy="query-grid-config--column-name"] .ps-query-grid-config__toggle').click();
    cy.get('#ps-qg-header-name').clear().type('Device');
    saveWidgetAndDashboard();

    cy.get(`${WIDGET} button[data-cy="data-grid--header-btn--Device"]`).should('be.visible');
  });

  describe('Accessibility (WCAG 2.1 AA)', () => {
    it('has no violations in the grid', () => {
      visitDashboard(group, gridConfig(group));
      cy.get(`${WIDGET} td[data-cy="data-grid--Level"] [role="progressbar"]`).should('have.length', 5);

      // The Name links have the Codex default link color: --c8y-link-color → --c8y-brand-primary →
      // --c8y-palette-green-40 (#119d11 on white: 3.58:1), which applies when the tenant has no own
      // branding. It is not the plugin's color (as in favorites-manager-plugin.cy.ts); to be reported
      // to the Web SDK team.
      checkA11y(WIDGET, [{ rule: 'color-contrast', selector: 'ps-query-grid-display a' }]);
    });

    it('has no violations in the configuration with a column expanded', () => {
      visitDashboard(group, gridConfig(group));

      openWidgetForEditing();
      cy.get('[data-cy="query-grid-config--column-status"] .ps-query-grid-config__toggle').click();
      cy.get('[data-cy="query-grid-config--column-status"] formly-form')
        .first()
        .scrollIntoView()
        .should('be.visible');

      // .btn-default buttons have the same Codex default color as the links (#119d11 on white,
      // 3.58:1) on a tenant without own branding: the platform's, not the plugin's.
      checkA11y('ps-query-grid-config', [
        { rule: 'color-contrast', selector: '.btn-default, .btn-default *' },
      ]);
    });
  });
});
