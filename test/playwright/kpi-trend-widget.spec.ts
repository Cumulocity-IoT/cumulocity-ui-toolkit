import { expect, test } from './support/fixtures';
import type { APIRequestContext } from '@playwright/test';
import { shell } from './support/dashboard';
import { expectAccessible } from './support/a11y';
import { holdRequests, is } from './support/requests';

/**
 * KPI Trend Widget e2e — runs against the tenant mock (windy-dev world).
 * Converted from cypress/e2e/kpi-trend-widget.cy.ts (main's version of 2026.12.03 included). The device with its measurement history is created on the
 * mock once; each test opens its own dashboard.
 */

const WIDGET_ID = 'windy.kpi-trend';
const WIDGET = 'ps-kpi-trend-widget';
const CONFIG = 'ps-kpi-trend-widget-config';
/** The widget's own hooks: `data-cy="kpi-trend--<name>"`; state is exposed as `data-variant`, `data-state`, `data-trend`. */
const cy = (name: string) => `[data-cy="kpi-trend--${name}"]`;
const FRAGMENT = 'e2e_Temperature';
const SERIES = 'T';
const UNIT = '°C';
/** The newest of the seeded measurements, so the value the widget shows. */
const CURRENT = 72;
/** One measurement every 5 minutes over the last hour, rising towards CURRENT. */
const HISTORY = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, CURRENT];
/**
 * "Now" for the seeded data: the page's clock. In a frozen run (`--frozen`) the page's `Date` stands a minute after
 * the world's `now`, so data created from Node's real clock would lie in the page's future.
 */
const NOW = process.env.C8Y_FROZEN_NOW
  ? new Date(process.env.C8Y_FROZEN_NOW).getTime() + 60_000
  : Date.now();

interface MO {
  id: string;
  name: string;
}

type VisitApp = (path?: string, options?: object) => Promise<void>;

function datapoint(device: MO, extra: Record<string, unknown> = {}) {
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

async function createDashboard(
  api: APIRequestContext,
  device: MO,
  config: Record<string, unknown>
): Promise<MO> {
  const res = await api.post('/inventory/managedObjects', {
    data: {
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
            _width: 5,
            _height: 4,
          },
        },
      },
      [`c8y_Dashboard!device!${device.id}`]: {},
    },
  });

  expect(res.ok()).toBeTruthy();

  return (await res.json()) as MO;
}

/** A device whose only value is 10 minutes old; the widget marks a value stale after one minute. */
async function createStaleDevice(api: APIRequestContext): Promise<MO> {
  const time = new Date(NOW - 10 * 60_000).toISOString();
  const res = await api.post('/inventory/managedObjects', {
    data: {
      name: `Generator stale ${NOW}`,
      c8y_IsDevice: {},
      c8y_LatestMeasurements: { [FRAGMENT]: { [SERIES]: { value: CURRENT, unit: UNIT, time } } },
    },
  });

  expect(res.ok()).toBeTruthy();
  const stale = (await res.json()) as MO;
  // withLatestValues=true answers from the measurements, not from the fragment alone
  const created = await api.post('/measurement/measurements', {
    data: {
      source: { id: stale.id },
      type: FRAGMENT,
      time,
      [FRAGMENT]: { [SERIES]: { value: CURRENT, unit: UNIT } },
    },
  });

  expect(created.ok()).toBeTruthy();

  return stale;
}

/** The widget's history read: held in flight to show the state before it arrives. */
const HISTORY_READ = is('GET', '/measurement/measurements/series');

test.describe('KPI Trend Widget', () => {
  let device: MO;

  /** `heldRequest`: a request is held on purpose, so the shell's loading bar does not come to rest (`ready: false`). */
  async function visitWithConfig(
    api: APIRequestContext,
    visitApp: VisitApp,
    config: Record<string, unknown>,
    { heldRequest = false } = {}
  ) {
    const dashboard = await createDashboard(api, device, config);

    await visitApp(`device/${device.id}/dashboard/${dashboard.id}`, {
      language: 'en',
      ...(heldRequest ? { ready: false } : {}),
      // The widget's host is display: contents and has no box of its own.
      waitFor: `${WIDGET} .kpi-trend`,
    });
  }

  test.beforeEach(async ({ mock, api }) => {
    await mock.reset();
    const time = (i: number) => new Date(NOW - (HISTORY.length - 1 - i) * 5 * 60_000).toISOString();
    const res = await api.post('/inventory/managedObjects', {
      data: {
        name: `Generator ${NOW}`,
        c8y_IsDevice: {},
        // The widget reads the current value from here before the first realtime update.
        c8y_LatestMeasurements: {
          [FRAGMENT]: { [SERIES]: { value: CURRENT, unit: UNIT, time: time(HISTORY.length - 1) } },
        },
      },
    });

    expect(res.ok()).toBeTruthy();
    device = (await res.json()) as MO;

    for (const [i, value] of HISTORY.entries()) {
      const created = await api.post('/measurement/measurements', {
        data: {
          source: { id: device.id },
          type: FRAGMENT,
          time: time(i),
          [FRAGMENT]: { [SERIES]: { value, unit: UNIT } },
        },
      });

      expect(created.ok()).toBeTruthy();
    }
  });

  test('shows the value against its maximum in the radial layout', async ({
    page,
    api,
    visitApp,
    reviewScreenshot,
  }) => {
    await visitWithConfig(api, visitApp, { datapoints: [datapoint(device)], variant: 'radial' });

    const widget = page.locator(WIDGET);

    await expect(widget.locator(cy('widget'))).toHaveAttribute('data-variant', 'radial');
    await expect(widget.locator(cy('label'))).toContainText('Generator temperature');
    await expect(widget.locator(cy('window'))).toHaveText('(1h)');
    await expect(widget.locator(cy('gauge'))).toHaveAttribute('data-state', 'default');
    await expect(widget.locator(cy('value'))).toContainText(String(CURRENT));
    await expect(widget.locator(cy('unit'))).toContainText(UNIT);
    // The history is rising, and a higher value is better by default.
    await expect(widget.locator(cy('sparkline'))).toHaveAttribute('d', /^M /);
    await expect(widget.locator(cy('trend'))).toHaveAttribute('data-trend', 'good');
    await expect(widget.locator(cy('trend'))).toContainText('▲');
    await reviewScreenshot('kpi-trend-widget/radial');
    await expectAccessible(page, WIDGET);
  });

  test('shows the value as a percentage ring in the compact layout', async ({
    page,
    api,
    visitApp,
    reviewScreenshot,
  }) => {
    await visitWithConfig(api, visitApp, {
      datapoints: [datapoint(device, { max: 200 })],
      variant: 'compact',
    });

    const widget = page.locator(WIDGET);

    await expect(widget.locator(cy('widget'))).toHaveAttribute('data-variant', 'compact');
    await expect(widget.locator(cy('value'))).toHaveText(String(CURRENT));
    await expect(widget.locator(cy('unit'))).toHaveText(UNIT);
    await expect(widget.locator(cy('ring-percent'))).toHaveText('36%');
    await reviewScreenshot('kpi-trend-widget/compact');
    await expectAccessible(page, WIDGET);
  });

  test('colors the gauge when the value is in the red range', async ({ page, api, visitApp }) => {
    await visitWithConfig(api, visitApp, {
      datapoints: [datapoint(device, { redRangeMin: 70, redRangeMax: 100 })],
      variant: 'compact',
    });

    await expect(page.locator(WIDGET).locator(cy('ring'))).toHaveAttribute(
      'data-state',
      'critical'
    );
  });

  test('shows the bare value without a maximum', async ({ page, api, visitApp }) => {
    await visitWithConfig(api, visitApp, {
      datapoints: [datapoint(device, { max: null })],
      variant: 'radial',
    });

    await expect(page.locator(WIDGET).locator(cy('gauge'))).toHaveCount(0);
    await expect(page.locator(WIDGET).locator(cy('value'))).toHaveText(String(CURRENT));
  });

  test('shows the value before the history arrives, with a placeholder for the trend', async ({
    page,
    api,
    visitApp,
  }) => {
    const history = await holdRequests(page, HISTORY_READ);

    await visitWithConfig(
      api,
      visitApp,
      { datapoints: [datapoint(device)], variant: 'radial' },
      { heldRequest: true }
    );
    const widget = page.locator(WIDGET);
    const placeholder = widget.locator(cy('spark-placeholder'));

    await expect(widget.locator(cy('value'))).toContainText(String(CURRENT));
    await expect(placeholder).toBeVisible();
    await expect(placeholder).toHaveAttribute('role', 'status');
    await expect(placeholder).toContainText('Loading trend…');
    await expect(widget.locator(cy('sparkline'))).toHaveCount(0);

    history.release();
    await expect(placeholder).toHaveCount(0);
    await expect(widget.locator(cy('sparkline'))).toHaveAttribute('d', /^M /);
  });

  test('reads the value from the measurement API when the device has no latest value', async ({
    page,
    api,
    visitApp,
  }) => {
    // The mock derives c8y_LatestMeasurements from the measurements; drop it to take the fallback.
    await page.route(
      (url) =>
        url.pathname.endsWith(`/inventory/managedObjects/${device.id}`) &&
        url.searchParams.get('withLatestValues') === 'true',
      async (route) => {
        const response = await route.fetch();
        const body = (await response.json()) as Record<string, unknown>;

        delete body['c8y_LatestMeasurements'];
        await route.fulfill({ response, json: body });
      }
    );
    const latest = page.waitForRequest((r) => {
      const url = new URL(r.url());

      return (
        r.method() === 'GET' &&
        url.pathname.endsWith('/measurement/measurements') &&
        url.searchParams.get('revert') === 'true' &&
        url.searchParams.get('pageSize') === '1'
      );
    });

    await visitWithConfig(api, visitApp, { datapoints: [datapoint(device)], variant: 'compact' });
    const query = new URL((await latest).url()).searchParams;

    expect(query.get('source')).toBe(device.id);
    expect(query.get('valueFragmentType')).toBe(FRAGMENT);
    expect(query.get('valueFragmentSeries')).toBe(SERIES);
    await expect(page.locator(WIDGET).locator(cy('value'))).toHaveText(String(CURRENT));
  });

  test('asks for a data point when none is configured', async ({ page, api, visitApp }) => {
    await visitWithConfig(api, visitApp, { datapoints: [] });

    await expect(page.locator(`${WIDGET} c8y-ui-empty-state`)).toBeVisible();
  });

  test('saves the layout chosen in the Appearance section', async ({
    page,
    api,
    visitApp,
    reviewScreenshot,
  }) => {
    await visitWithConfig(api, visitApp, { datapoints: [datapoint(device)], variant: 'radial' });
    await shell(page).dashboard.editWidget(0);

    await page.getByRole('button', { name: 'Appearance' }).click();
    // The radio is visually hidden (sr-only): its preview card label takes the click.
    const compactCard = page.locator(
      '[data-cy="kpi-trend-config--variant"][data-variant="compact"]'
    );

    await compactCard.click();
    await expect(compactCard.locator('[data-cy="kpi-trend-config--variant-radio"]')).toBeChecked();
    // Only the dialog's preview can be compact before the save: it follows the form.
    await expect(
      shell(page).widgetConfig.root.locator(WIDGET).locator(cy('widget'))
    ).toHaveAttribute('data-variant', 'compact');
    await reviewScreenshot('kpi-trend-widget/config');
    await expectAccessible(page, 'ps-kpi-trend-widget-config');

    const saved = page.waitForRequest(
      (req) => req.method() === 'PUT' && /\/inventory\/managedObjects\/\d+/.test(req.url())
    );

    await shell(page).widgetConfig.save();
    await shell(page).dashboard.save();

    const children = (await saved).postDataJSON().c8y_Dashboard.children as Record<
      string,
      { config: Record<string, unknown> }
    >;

    expect(Object.values(children)[0].config).toHaveProperty('variant', 'compact');
    // The widget on the dashboard, not the preview of the config modal (which lingers while the modal closes).
    await expect(
      shell(page).dashboard.widgets.locator(WIDGET).locator(cy('widget'))
    ).toHaveAttribute('data-variant', 'compact');
  });
  // axe-core, WCAG 2.1 AA, limited to the plugin's own components; each state after its data rendered. The radial
  // and compact layouts and the configuration are scanned in the tests above, with their review screenshots.
  test.describe('Accessibility (WCAG 2.1 AA)', () => {
    test('radial layout without a maximum', async ({ page, api, visitApp }) => {
      await visitWithConfig(api, visitApp, {
        datapoints: [datapoint(device, { max: null })],
        variant: 'radial',
      });
      await expect(page.locator(WIDGET).locator(cy('value'))).toHaveText(String(CURRENT));
      await expectAccessible(page, WIDGET);
    });

    test('compact layout in the red range', async ({ page, api, visitApp }) => {
      await visitWithConfig(api, visitApp, {
        datapoints: [datapoint(device, { redRangeMin: 70, redRangeMax: 100 })],
        variant: 'compact',
      });
      await expect(page.locator(WIDGET).locator(cy('ring'))).toHaveAttribute(
        'data-state',
        'critical'
      );
      await expectAccessible(page, WIDGET);
    });

    test('a rising trend where lower is better', async ({ page, api, visitApp }) => {
      await visitWithConfig(api, visitApp, {
        datapoints: [datapoint(device)],
        variant: 'radial',
        higherIsBetter: false,
      });
      const trend = page.locator(WIDGET).locator(cy('trend'));

      await expect(trend).toHaveAttribute('data-trend', 'bad');
      await expect(trend).toContainText('▲');
      await expectAccessible(page, WIDGET);
    });

    for (const variant of ['radial', 'compact'] as const) {
      test(`a stale value in the ${variant} layout`, async ({ page, api, visitApp }) => {
        device = await createStaleDevice(api);
        await visitWithConfig(api, visitApp, { datapoints: [datapoint(device)], variant });
        const widget = page.locator(WIDGET);

        await expect(widget.locator(cy('widget'))).toHaveAttribute('data-stale', 'true');
        await expect(widget.locator(cy('stale'))).toBeVisible();
        await expect(widget.locator(cy('value'))).toContainText(String(CURRENT));
        await expectAccessible(page, WIDGET);
      });

      test(`trend placeholder in the ${variant} layout`, async ({ page, api, visitApp }) => {
        const history = await holdRequests(page, HISTORY_READ);

        await visitWithConfig(
          api,
          visitApp,
          { datapoints: [datapoint(device)], variant },
          { heldRequest: true }
        );
        const widget = page.locator(WIDGET);

        await expect(widget.locator(cy('value'))).toContainText(String(CURRENT));
        await expect(widget.locator(cy('spark-placeholder'))).toBeVisible();
        await expectAccessible(page, WIDGET);
        history.release();
      });
    }

    test('empty state without a data point', async ({ page, api, visitApp }) => {
      await visitWithConfig(api, visitApp, { datapoints: [] });
      await expect(page.locator(`${WIDGET} c8y-ui-empty-state`)).toBeVisible();
      await expectAccessible(page, WIDGET);
    });

    test('Appearance configuration and its help popover', async ({ page, api, visitApp }) => {
      await visitWithConfig(api, visitApp, { datapoints: [datapoint(device)], variant: 'radial' });
      await shell(page).dashboard.editWidget(0);
      await page.getByRole('button', { name: 'Appearance' }).click();
      const config = page.locator(CONFIG);
      const windowField = config.getByRole('spinbutton', { name: /Trend window/ });

      await expect(windowField).toBeVisible();
      await expectAccessible(page, CONFIG);

      // The popover is rendered on body, outside the configuration's tag.
      // `has` is matched inside each form group: a locator from the page, not one rooted at the configuration
      const help = config
        .locator('c8y-form-group', { has: page.getByRole('spinbutton', { name: /Trend window/ }) })
        .locator('[data-cy="kpi-trend-config--help"]');
      const popover = page.locator('popover-container');

      await help.focus();
      await expect(popover).toBeVisible();
      await expectAccessible(page, 'popover-container');

      // Esc closes the popover only, not the configuration around it (WCAG 1.4.13).
      await page.keyboard.press('Escape');
      await expect(popover).toHaveCount(0);
      await expect(help).toBeFocused();
      await expect(config).toBeVisible();
    });
  });
});
