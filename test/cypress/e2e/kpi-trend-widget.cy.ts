/// <reference types="cypress" />
import { IManagedObject } from '@c8y/client';
import { openWidgetForEditing, saveWidgetAndDashboard } from '@cumulocity-iot/ui-sdk/cypress';
import { checkA11y } from '../support/a11y';
import { expectFitsTile } from '../support/layout';

const WIDGET_ID = 'windy.kpi-trend';
const WIDGET = 'ps-kpi-trend-widget';
const FRAGMENT = 'e2e_Temperature';
const SERIES = 'T';
const UNIT = '°C';
/** The newest of the seeded measurements, so the value the widget shows. */
const CURRENT = 72;
/** One measurement every 5 minutes over the last hour, rising towards CURRENT. */
const HISTORY = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, CURRENT];

function datapoint(device: IManagedObject, extra: Record<string, unknown> = {}) {
  return {
    __active: true,
    __target: { id: device.id, name: device.name },
    fragment: FRAGMENT,
    series: SERIES,
    label: 'Generator temperature',
    unit: UNIT,
    min: 0,
    max: 100,
    color: '#1776bf',
    ...extra,
  };
}

function createDashboard(
  device: IManagedObject,
  config: Record<string, unknown>,
  size: { width: number; height: number } = { width: 5, height: 4 }
): Cypress.Chainable<IManagedObject> {
  return cy
    .c8yclient((c) =>
      c.inventory.create({
        name: 'KPI Trend Dashboard',
        c8y_Dashboard: {
          name: 'KPI Trend Dashboard',
          icon: 'th',
          priority: 10000,
          children: {
            kt1: {
              id: 'kt1',
              componentId: WIDGET_ID,
              name: WIDGET_ID,
              title: 'KPI trend',
              config,
              _x: 0,
              _y: 0,
              _width: size.width,
              _height: size.height,
            },
          },
        },
        [`c8y_Dashboard!device!${device.id}`]: {},
      })
    )
    .then((res) => res.body as IManagedObject);
}

/**
 * Holds the widget's history read (`/measurement/measurements/series`) until `release` is called,
 * so the state before it arrives can be asserted. Register before the visit.
 */
function holdHistory(): { release: () => void } {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));

  cy.intercept({ method: 'GET', pathname: '/measurement/measurements/series' }, (req) =>
    released.then(() => req.continue())
  ).as('history');

  return { release: () => release() };
}

describe('KPI Trend Widget', () => {
  let device: IManagedObject;

  function visitWithConfig(config: Record<string, unknown>) {
    createDashboard(device, config).then((dashboard) =>
      cy.visitApp(`device/${device.id}/dashboard/${dashboard.id}`, {
        language: 'en',
        // The widget's host is display: contents and has no box of its own.
        waitFor: `${WIDGET} .kpi-trend`,
      })
    );
  }

  before(() => {
    cy.getAuth().login();
    const now = Date.now();
    const time = (i: number) => new Date(now - (HISTORY.length - 1 - i) * 5 * 60_000).toISOString();
    cy.createDevice({
      name: `Generator ${now}`,
      // The widget reads the current value from here before the first realtime update.
      c8y_LatestMeasurements: {
        [FRAGMENT]: { [SERIES]: { value: CURRENT, unit: UNIT, time: time(HISTORY.length - 1) } },
      },
    }).then((d) => {
      device = d;
      HISTORY.forEach((value, i) =>
        cy.c8yclient((c) =>
          c.measurement.create({
            source: { id: d.id },
            type: FRAGMENT,
            time: time(i),
            [FRAGMENT]: { [SERIES]: { value, unit: UNIT } },
          })
        )
      );
    });
  });

  beforeEach(() => {
    cy.getAuth().login().disableGainsight();
  });

  it('shows the value against its maximum in the radial layout', () => {
    visitWithConfig({ datapoints: [datapoint(device)], variant: 'radial' });

    cy.get(`${WIDGET} .kpi-trend--radial`).should('exist');
    cy.get(`${WIDGET} .kpi-trend__label`).should('contain.text', 'Generator temperature');
    cy.get(`${WIDGET} .kpi-trend__window-badge`).should('have.text', '(1h)');
    cy.get(`${WIDGET} ps-kpi-trend-gauge-arc`).should('exist').and('not.have.class', 'kt-gauge-arc--critical');
    cy.get(`${WIDGET} .kt-gauge-arc__value`).should('contain.text', String(CURRENT));
    cy.get(`${WIDGET} .kt-gauge-arc__sub`).should('contain.text', UNIT);
    // The history is rising, and a higher value is better by default.
    cy.get(`${WIDGET} .kpi-trend__spark-line`).invoke('attr', 'd').should('match', /^M /);
    cy.get(`${WIDGET} .kpi-trend__trend`)
      .should('have.class', 'kpi-trend__trend--good')
      .and('contain.text', '▲');
  });

  it('shows the value as a percentage ring in the compact layout', () => {
    visitWithConfig({ datapoints: [datapoint(device, { max: 200 })], variant: 'compact' });

    cy.get(`${WIDGET} .kpi-trend--compact`).should('exist');
    cy.get(`${WIDGET} .kpi-trend__compact-value`).should('have.text', String(CURRENT));
    cy.get(`${WIDGET} .kpi-trend__compact-unit`).should('have.text', UNIT);
    cy.get(`${WIDGET} .kpi-trend__ring-pct`).should('have.text', '36%');
  });

  it('colors the gauge when the value is in the red range', () => {
    visitWithConfig({
      datapoints: [datapoint(device, { redRangeMin: 70, redRangeMax: 100 })],
      variant: 'compact',
    });

    cy.get(`${WIDGET} .kpi-trend__compact-ring`).should('have.class', 'kpi-trend__compact-ring--critical');
  });

  it('shows the bare value without a maximum', () => {
    visitWithConfig({ datapoints: [datapoint(device, { max: null })], variant: 'radial' });

    cy.get(`${WIDGET} ps-kpi-trend-gauge-arc`).should('not.exist');
    cy.get(`${WIDGET} .kpi-trend__value-large`).should('have.text', String(CURRENT));
  });

  it('shows the value before the history arrives, with a placeholder for the trend', () => {
    const history = holdHistory();
    visitWithConfig({ datapoints: [datapoint(device)], variant: 'radial' });

    cy.get(`${WIDGET} .kt-gauge-arc__value`).should('contain.text', String(CURRENT));
    cy.get(`${WIDGET} .kpi-trend__spark-placeholder`)
      .should('be.visible')
      .and('have.attr', 'role', 'status')
      .and('contain.text', 'Loading trend…');
    cy.get(`${WIDGET} .kpi-trend__spark-line`).should('not.exist');

    cy.then(() => history.release());
    cy.wait('@history');
    cy.get(`${WIDGET} .kpi-trend__spark-placeholder`).should('not.exist');
    cy.get(`${WIDGET} .kpi-trend__spark-line`).invoke('attr', 'd').should('match', /^M /);
  });

  it('reads the value from the measurement API when the device has no latest value', () => {
    // The mock derives c8y_LatestMeasurements from the measurements; drop it to take the fallback.
    cy.intercept(
      {
        method: 'GET',
        pathname: `/inventory/managedObjects/${device.id}`,
        query: { withLatestValues: 'true' },
      },
      (req) =>
        req.continue((res) => {
          delete (res.body as Record<string, unknown>)['c8y_LatestMeasurements'];
          res.send();
        })
    ).as('latestValues');
    cy.intercept({
      method: 'GET',
      pathname: '/measurement/measurements',
      query: { revert: 'true', pageSize: '1' },
    }).as('latestMeasurement');
    visitWithConfig({ datapoints: [datapoint(device)], variant: 'compact' });

    cy.wait('@latestValues');
    cy.wait('@latestMeasurement')
      .its('request.query')
      .should('include', {
        source: device.id,
        valueFragmentType: FRAGMENT,
        valueFragmentSeries: SERIES,
      });
    cy.get(`${WIDGET} .kpi-trend__compact-value`).should('have.text', String(CURRENT));
  });

  it('asks for a data point when none is configured', () => {
    visitWithConfig({ datapoints: [] });

    cy.get(`${WIDGET} c8y-ui-empty-state`).should('be.visible');
  });

  it('saves the layout chosen in the Appearance section', () => {
    visitWithConfig({ datapoints: [datapoint(device)], variant: 'radial' });
    cy.intercept('PUT', '**/inventory/managedObjects/*').as('saveDashboard');
    openWidgetForEditing();

    cy.contains('button', 'Appearance').click();
    cy.get('ps-kpi-trend-widget-config input[name="kpiVariant"][value="compact"]').check({ force: true });
    // Only the dialog's preview can be compact before the save: it follows the form.
    cy.get(`${WIDGET} .kpi-trend--compact`).should('exist');
    saveWidgetAndDashboard();

    cy.wait('@saveDashboard')
      .its('request.body.c8y_Dashboard.children')
      .then((children: Record<string, { config: Record<string, unknown> }>) => {
        expect(Object.values(children)[0].config).to.have.property('variant', 'compact');
      });
    cy.get(`${WIDGET} .kpi-trend--compact`).should('exist');
  });

  // axe-core, WCAG 2.1 AA, limited to the plugin's own components; each state after its data rendered.
  describe('adapting to the tile size', () => {
    // Tiles grow with the dashboard's width: at the default 1920 px viewport a 2×2 tile is 276×160 px,
    // on a 1440 px laptop screen 172×88 px.
    beforeEach(() => cy.viewport(1440, 900));

    // 2×2 and 12×2 are as short as a tile gets, 3×3 is small
    for (const variant of ['radial', 'compact']) {
      for (const [width, height] of [
        [2, 2],
        [12, 2],
        [3, 3],
      ]) {
        it(`fits the ${variant} variant into a ${width}×${height} tile`, () => {
          createDashboard(device, { datapoints: [datapoint(device)], variant }, { width, height }).then((dashboard) =>
            cy.visitApp(`device/${device.id}/dashboard/${dashboard.id}`, {
              language: 'en',
              waitFor: `${WIDGET} .kpi-trend--${variant}`,
            })
          );
          // rendered, not loading: the current value is shown and the history replaced its placeholder
          cy.get(`${WIDGET} ${variant === 'radial' ? '.kt-gauge-arc__value' : '.kpi-trend__compact-value'}`).should(
            'contain.text',
            String(CURRENT)
          );
          cy.get(`${WIDGET} .kpi-trend__spark-placeholder`).should('not.exist');

          expectFitsTile(WIDGET);
        });
      }
    }
  });

  describe('Accessibility (WCAG 2.1 AA)', () => {
    const CONFIG = 'ps-kpi-trend-widget-config';

    it('radial layout', () => {
      visitWithConfig({ datapoints: [datapoint(device)], variant: 'radial' });
      cy.get(`${WIDGET} .kt-gauge-arc__value`).should('contain.text', String(CURRENT));
      cy.get(`${WIDGET} .kpi-trend__trend`).should('be.visible');

      checkA11y(WIDGET);
    });

    it('radial layout without a maximum', () => {
      visitWithConfig({ datapoints: [datapoint(device, { max: null })], variant: 'radial' });
      cy.get(`${WIDGET} .kpi-trend__value-large`).should('have.text', String(CURRENT));

      checkA11y(WIDGET);
    });

    it('compact layout', () => {
      visitWithConfig({ datapoints: [datapoint(device)], variant: 'compact' });
      cy.get(`${WIDGET} .kpi-trend__compact-value`).should('have.text', String(CURRENT));
      cy.get(`${WIDGET} .kpi-trend__trend`).should('be.visible');

      checkA11y(WIDGET);
    });

    it('compact layout in the red range', () => {
      visitWithConfig({
        datapoints: [datapoint(device, { redRangeMin: 70, redRangeMax: 100 })],
        variant: 'compact',
      });
      cy.get(`${WIDGET} .kpi-trend__compact-ring--critical`).should('exist');

      checkA11y(WIDGET);
    });

    it('a rising trend where lower is better', () => {
      visitWithConfig({
        datapoints: [datapoint(device)],
        variant: 'radial',
        higherIsBetter: false,
      });
      cy.get(`${WIDGET} .kpi-trend__trend--bad`).should('contain.text', '▲');

      checkA11y(WIDGET);
    });

    /** A device whose only value is 10 minutes old; the widget marks a value stale after one minute. */
    function staleDevice(): Cypress.Chainable<IManagedObject> {
      const time = new Date(Date.now() - 10 * 60_000).toISOString();

      return cy
        .createDevice({
          name: `Generator stale ${Date.now()}`,
          c8y_LatestMeasurements: { [FRAGMENT]: { [SERIES]: { value: CURRENT, unit: UNIT, time } } },
        })
        .then((stale) =>
          // withLatestValues=true answers from the measurements, not from the fragment alone.
          cy
            .c8yclient((c) =>
              c.measurement.create({
                source: { id: stale.id },
                type: FRAGMENT,
                time,
                [FRAGMENT]: { [SERIES]: { value: CURRENT, unit: UNIT } },
              })
            )
            .then(() => stale)
        );
    }

    it('a stale value in the radial layout', () => {
      staleDevice().then((stale) =>
        visitWithConfig({ datapoints: [datapoint(stale)], variant: 'radial' })
      );
      cy.get(`${WIDGET} .kpi-trend__stale-badge`).should('be.visible');
      cy.get(`${WIDGET} ps-kpi-trend-gauge-arc`).should('have.class', 'kt-gauge-arc--stale');

      checkA11y(WIDGET);
    });

    it('a stale value in the compact layout', () => {
      staleDevice().then((stale) =>
        visitWithConfig({ datapoints: [datapoint(stale)], variant: 'compact' })
      );
      cy.get(`${WIDGET} .kpi-trend--stale .kpi-trend__compact-value`).should(
        'have.text',
        String(CURRENT)
      );

      checkA11y(WIDGET);
    });

    it('trend placeholder in the radial layout', () => {
      const history = holdHistory();
      visitWithConfig({ datapoints: [datapoint(device)], variant: 'radial' });
      cy.get(`${WIDGET} .kt-gauge-arc__value`).should('contain.text', String(CURRENT));
      cy.get(`${WIDGET} .kpi-trend__spark-placeholder`).should('be.visible');

      checkA11y(WIDGET);
      cy.then(() => history.release());
    });

    it('trend placeholder in the compact layout', () => {
      const history = holdHistory();
      visitWithConfig({ datapoints: [datapoint(device)], variant: 'compact' });
      cy.get(`${WIDGET} .kpi-trend__compact-value`).should('have.text', String(CURRENT));
      cy.get(`${WIDGET} .kpi-trend__spark-placeholder`).should('be.visible');

      checkA11y(WIDGET);
      cy.then(() => history.release());
    });

    it('empty state without a data point', () => {
      visitWithConfig({ datapoints: [] });
      cy.get(`${WIDGET} c8y-ui-empty-state`).should('be.visible');

      checkA11y(WIDGET);
    });

    it('Appearance configuration and its help popover', () => {
      visitWithConfig({ datapoints: [datapoint(device)], variant: 'radial' });
      openWidgetForEditing();
      cy.contains('button', 'Appearance').click();
      cy.get(`${CONFIG} #kpiTrendWindowAmount`).should('be.visible');

      checkA11y(CONFIG);

      // The popover is rendered on body, outside the section's tag.
      cy.get(`${CONFIG} .btn-help`).first().focus();
      cy.get('.kpi-config__help-popover').should('be.visible');
      checkA11y('.kpi-config__help-popover');

      // Esc closes the popover only, not the configuration around it (WCAG 1.4.13).
      cy.focused().trigger('keydown', { key: 'Escape' });
      cy.get('.kpi-config__help-popover').should('not.exist');
      cy.focused().should('have.class', 'btn-help');
      cy.get(CONFIG).should('be.visible');
    });
  });
});
