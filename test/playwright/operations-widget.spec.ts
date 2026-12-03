import { expect, test } from './support/fixtures';
import type { APIRequestContext, Page, Request } from '@playwright/test';
import { DASHBOARD_READY, shell } from './support/dashboard';
import { expectAccessible } from './support/a11y';
import { expectNotPending, expectPending, holdRequests } from './support/requests';

/**
 * Operations Widget — runs against the tenant mock (windy-dev world), reset before every test.
 * Each test creates its own agent device and a device dashboard holding one configured widget.
 */
const WIDGET_ID = 'c8y.operations-widget.plugin';
const WIDGET = 'c8y-operations-widget';
const cy = (name: string) => `[data-cy="operations-widget--${name}"]`;
const BUTTON = `${WIDGET} ${cy('button')}`;
/** ngx-bootstrap's container of the open modal: the plugin's modal templates have no root element of their own. */
const MODAL = '.modal-content';

interface MO {
  id: string;
  name: string;
  c8y_SupportedOperations?: string[];
}

interface ButtonConfig {
  label: string;
  description: string;
  operationFragment: string;
  operationValue: string;
  showModal: boolean;
  modalText?: string;
  buttonClasses?: string;
  icon?: string;
  fields?: unknown[];
}

type VisitApp = (path?: string, options?: object) => Promise<void>;

const path = (r: Request) => new URL(r.url()).pathname;
const isOperationPost = (r: Request) =>
  r.method() === 'POST' && path(r).endsWith('/devicecontrol/operations');

/** Creates a device with supported operations in the (mock) inventory. */
async function createTestDevice(api: APIRequestContext): Promise<MO> {
  const res = await api.post('/inventory/managedObjects', {
    data: {
      name: `Ops Device ${Date.now()}`,
      c8y_IsDevice: {},
      c8y_SupportedOperations: ['c8y_Restart', 'c8y_Command'],
      // the mock only accepts operations for agents
      com_cumulocity_model_Agent: {},
    },
  });

  expect(res.ok()).toBeTruthy();

  return (await res.json()) as MO;
}

/** Creates a device dashboard holding one operations widget with the given config. */
async function createDashboard(
  api: APIRequestContext,
  device: MO,
  config: Record<string, unknown>
): Promise<MO> {
  const widgetKey = `${Date.now()}`;
  const children = {
    [widgetKey]: {
      id: widgetKey,
      componentId: WIDGET_ID,
      name: WIDGET_ID,
      title: 'Operations',
      config,
      _x: 0,
      _y: 0,
      _width: 12,
      _height: 6,
    },
  };
  const res = await api.post('/inventory/managedObjects', {
    data: {
      name: 'Ops Dashboard',
      c8y_Dashboard: { name: 'Ops Dashboard', icon: 'th', priority: 10000, children },
      [`c8y_Dashboard!device!${device.id}`]: {},
    },
  });

  expect(res.ok()).toBeTruthy();

  return (await res.json()) as MO;
}

const deviceRef = (device: MO) => ({
  id: device.id,
  name: device.name,
  c8y_SupportedOperations: device.c8y_SupportedOperations,
});

function restartButton(device: MO, overrides: Partial<ButtonConfig> = {}): ButtonConfig {
  return {
    label: 'Restart',
    description: 'Restart the device',
    operationFragment: 'c8y_Restart',
    operationValue: JSON.stringify({ deviceId: device.id, c8y_Restart: {} }),
    showModal: false,
    buttonClasses: 'btn-primary',
    icon: 'refresh',
    fields: [],
    ...overrides,
  };
}

async function visitDevice(
  page: Page,
  visitApp: VisitApp,
  device: MO,
  selector = WIDGET
): Promise<void> {
  await visitApp(`device/${device.id}`, { language: 'en', waitFor: selector });
  // the shell redirects to the dashboard route and re-renders the widget; wait for that
  await expect(page).toHaveURL(/\/dashboard\//);
  await expect(page.locator(selector)).toBeVisible();
}

const button = (page: Page, label: string) => page.locator(`${BUTTON}[data-label="${label}"]`);

test.describe('Operations Widget', () => {
  let device: MO;

  test.beforeEach(async ({ mock, api }) => {
    await mock.reset();
    device = await createTestDevice(api);
  });

  test('is listed in the add-widget dialog and opens its config form', async ({
    page,
    api,
    visitApp,
  }) => {
    await createDashboard(api, device, {});
    await visitApp(`device/${device.id}`, { language: 'en', waitFor: DASHBOARD_READY });
    await shell(page).dashboard.addWidget('Operations');
    await expect(page.locator('app-operations-widget-config')).toBeAttached();
  });

  test('renders configured buttons with label, color, icon and description', async ({
    page,
    api,
    visitApp,
    reviewScreenshot,
  }) => {
    await createDashboard(api, device, {
      device: deviceRef(device),
      buttons: [
        restartButton(device),
        restartButton(device, {
          label: 'Second',
          description: 'Second button',
          buttonClasses: 'btn-danger',
          icon: undefined,
        }),
      ],
    });
    await visitDevice(page, visitApp, device);

    await expect(page.locator(BUTTON)).toHaveCount(2);
    const first = button(page, 'Restart');

    await expect(first).toContainText('Restart');
    await expect(first).toHaveAttribute('data-variant', 'btn-primary');
    await expect(first).toHaveAttribute('title', 'Restart the device');
    await expect(first.locator(cy('button-icon'))).toHaveCount(1);
    const second = button(page, 'Second');

    await expect(second).toContainText('Second');
    await expect(second).toHaveAttribute('data-variant', 'btn-danger');
    await expect(second.locator(cy('button-icon'))).toHaveCount(0);
    await reviewScreenshot('operations-widget/buttons');
    await expectAccessible(page, WIDGET);
  });

  test('creates the operation directly when no confirmation is required', async ({
    page,
    api,
    visitApp,
  }) => {
    await createDashboard(api, device, {
      device: deviceRef(device),
      buttons: [restartButton(device)],
    });
    await visitDevice(page, visitApp, device);

    const create = page.waitForResponse((r) => isOperationPost(r.request()));

    await button(page, 'Restart').click();

    const response = await create;

    expect(response.request().postDataJSON()).toMatchObject({
      deviceId: device.id,
      c8y_Restart: {},
      description: 'Restart the device',
    });
    expect(response.status()).toBeLessThan(300);
    await expect(shell(page).alerts.severity('success')).toContainText(
      "Operation 'Restart' successfully created."
    );
  });

  test('shows an error alert when creating the operation fails', async ({
    page,
    api,
    visitApp,
  }) => {
    await createDashboard(api, device, {
      device: deviceRef(device),
      buttons: [restartButton(device)],
    });
    await page.route(
      (url) => url.pathname.endsWith('/devicecontrol/operations'),
      (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({ status: 500, json: {} })
          : route.fallback()
    );
    await visitDevice(page, visitApp, device);

    const create = page.waitForRequest(isOperationPost);

    await button(page, 'Restart').click();
    await create;
    await expect(shell(page).alerts.severity('danger')).toContainText(
      "Failed to create 'Restart' operation."
    );
  });

  test('asks for confirmation and only sends the operation after confirming', async ({
    page,
    api,
    visitApp,
  }) => {
    await createDashboard(api, device, {
      device: deviceRef(device),
      buttons: [restartButton(device, { showModal: true, modalText: 'Really restart?' })],
    });
    const posts: Request[] = [];

    page.on('request', (r) => isOperationPost(r) && posts.push(r));
    await visitDevice(page, visitApp, device);

    // cancel: no request
    await button(page, 'Restart').click();
    await expect(page.locator(cy('confirm-text'))).toHaveText('Really restart?');
    await page.locator(cy('confirm-cancel')).click();
    await expect(page.locator(cy('confirm'))).toHaveCount(0);
    expect(posts).toHaveLength(0);

    // confirm: request sent
    const create = page.waitForRequest(isOperationPost);

    await button(page, 'Restart').click();
    await page.locator(cy('confirm-ok')).click();
    expect((await create).postDataJSON().c8y_Restart).toEqual({});
    await expect(shell(page).alerts.severity('success')).toBeVisible();
  });

  test('collects placeholder values in a form, previews the payload and sends it', async ({
    page,
    api,
    visitApp,
    reviewScreenshot,
  }) => {
    await createDashboard(api, device, {
      device: deviceRef(device),
      buttons: [
        restartButton(device, {
          label: 'Command',
          description: 'Send shell command',
          operationFragment: 'c8y_Command',
          operationValue: JSON.stringify({
            deviceId: device.id,
            c8y_Command: { text: '{{text}}', mode: '{{mode}}' },
          }),
          fields: [
            {
              key: 'text',
              path: 'c8y_Command.text',
              label: 'Command text',
              type: 'input',
              options: [],
            },
            {
              key: 'mode',
              path: 'c8y_Command.mode',
              label: 'Mode',
              type: 'select',
              options: [
                { label: 'Fast', value: 'fast' },
                { label: 'Slow', value: 'slow' },
              ],
            },
          ],
        }),
      ],
    });
    await visitDevice(page, visitApp, device);

    await button(page, 'Command').click();
    await expect(page.locator(cy('operation-title'))).toHaveText('Configure Operation');
    // the Formly fields are located by their label
    const form = page.locator(cy('operation-form'));
    const send = page.locator(cy('operation-send'));

    await expect(form.getByLabel('Command text', { exact: true })).toBeVisible();
    await expect(send).toBeDisabled();

    await form.getByLabel('Command text', { exact: true }).fill('reboot now');
    await form.getByLabel('Mode', { exact: true }).selectOption({ label: 'Slow' });
    await expect(page.locator(cy('operation-preview'))).toContainText('reboot now');
    await expect(page.locator(cy('operation-preview'))).toContainText('slow');
    await reviewScreenshot('operations-widget/command-modal');
    await expectAccessible(page, MODAL);

    const create = page.waitForRequest(isOperationPost);

    await expect(send).toBeEnabled();
    await send.click();
    const body = (await create).postDataJSON();

    expect(body).toMatchObject({ deviceId: device.id, description: 'Send shell command' });
    expect(body.c8y_Command).toEqual({ text: 'reboot now', mode: 'slow' });
  });

  test.describe('while the operation is being created', () => {
    test('the button is pending and a double click sends the operation once', async ({
      page,
      api,
      visitApp,
    }) => {
      await createDashboard(api, device, {
        device: deviceRef(device),
        buttons: [restartButton(device)],
      });
      const { requests: posts, release } = await holdRequests(page, isOperationPost);

      await visitDevice(page, visitApp, device);
      const restart = button(page, 'Restart');

      await restart.dblclick();
      await expectPending(restart);
      expect(posts).toHaveLength(1);

      release();
      await expect(shell(page).alerts.severity('success')).toBeVisible();
      await expectNotPending(restart);
      expect(posts).toHaveLength(1);
    });

    test('the confirm button is pending, a double click sends once, and the dialog closes when done', async ({
      page,
      api,
      visitApp,
    }) => {
      await createDashboard(api, device, {
        device: deviceRef(device),
        buttons: [restartButton(device, { showModal: true, modalText: 'Really restart?' })],
      });
      const { requests: posts, release } = await holdRequests(page, isOperationPost);

      await visitDevice(page, visitApp, device);
      await button(page, 'Restart').click();
      const ok = page.locator(cy('confirm-ok'));

      await ok.dblclick();
      await expectPending(ok);
      await expect(page.locator(cy('confirm'))).toBeVisible();
      expect(posts).toHaveLength(1);

      release();
      await expect(page.locator(cy('confirm'))).toHaveCount(0);
      await expect(shell(page).alerts.severity('success')).toBeVisible();
      expect(posts).toHaveLength(1);
    });

    test('the form stays open with a pending Send until the operation is created', async ({
      page,
      api,
      visitApp,
    }) => {
      await createDashboard(api, device, {
        device: deviceRef(device),
        buttons: [
          restartButton(device, {
            label: 'Command',
            operationFragment: 'c8y_Command',
            operationValue: JSON.stringify({
              deviceId: device.id,
              c8y_Command: { text: '{{text}}' },
            }),
            fields: [
              {
                key: 'text',
                path: 'c8y_Command.text',
                label: 'Command text',
                type: 'input',
                options: [],
              },
            ],
          }),
        ],
      });
      const { requests: posts, release } = await holdRequests(page, isOperationPost);

      await visitDevice(page, visitApp, device);
      await button(page, 'Command').click();
      await page
        .locator(cy('operation-form'))
        .getByLabel('Command text', { exact: true })
        .fill('reboot');
      const send = page.locator(cy('operation-send'));

      await send.dblclick();
      await expectPending(send);
      await expect(page.locator(cy('operation-title'))).toBeVisible();
      expect(posts).toHaveLength(1);

      release();
      await expect(page.locator(cy('operation-title'))).toHaveCount(0);
      await expect(shell(page).alerts.severity('success')).toBeVisible();
      expect(posts).toHaveLength(1);
    });

    test('a form dismissed with Esc while sending does not close the next form when the send finishes', async ({
      page,
      api,
      visitApp,
    }) => {
      const commandButton = (label: string) =>
        restartButton(device, {
          label,
          operationFragment: 'c8y_Command',
          operationValue: JSON.stringify({
            deviceId: device.id,
            c8y_Command: { text: '{{text}}' },
          }),
          fields: [
            {
              key: 'text',
              path: 'c8y_Command.text',
              label: 'Command text',
              type: 'input',
              options: [],
            },
          ],
        });

      await createDashboard(api, device, {
        device: deviceRef(device),
        buttons: [commandButton('First'), commandButton('Second')],
      });
      const { requests: posts, release } = await holdRequests(page, isOperationPost);

      await visitDevice(page, visitApp, device);
      const form = page.locator(cy('operation-form'));

      await button(page, 'First').click();
      await form.getByLabel('Command text', { exact: true }).fill('first');
      await page.locator(cy('operation-send')).click();
      await expect.poll(() => posts.length).toBe(1);

      // the user gives up waiting and opens the other button's form
      await page.keyboard.press('Escape');
      await expect(page.locator(cy('operation-title'))).toHaveCount(0);
      await button(page, 'Second').click();
      await form.getByLabel('Command text', { exact: true }).fill('second');

      // the first send finishes: the second form stays open with what was typed
      release();
      await expect(shell(page).alerts.severity('success')).toBeVisible();
      // A form that stays open has no event to wait for: give the finished send a second to (wrongly) close it.
      // `show`, not visibility: a hidden modal fades out for a moment, but loses `show` the moment it is hidden.
      await page.waitForTimeout(1_000);
      await expect(
        page.locator('modal-container', { has: page.locator(cy('operation-title')) })
      ).toHaveClass(/\bshow\b/);
      await expect(form.getByLabel('Command text', { exact: true })).toHaveValue('second');
      expect(posts).toHaveLength(1);
    });

    test('a confirmation dismissed with Esc while sending cannot send the operation a second time', async ({
      page,
      api,
      visitApp,
    }) => {
      await createDashboard(api, device, {
        device: deviceRef(device),
        buttons: [restartButton(device, { showModal: true, modalText: 'Really restart?' })],
      });
      const { requests: posts, release } = await holdRequests(page, isOperationPost);

      await visitDevice(page, visitApp, device);
      const restart = button(page, 'Restart');

      await restart.click();
      await page.locator(cy('confirm-ok')).click();
      await expect.poll(() => posts.length).toBe(1);
      await page.keyboard.press('Escape');
      await expect(page.locator(cy('confirm'))).toHaveCount(0);

      // the widget's button stays pending until the first send is done: no second confirmation, no second send
      await expectPending(restart);

      release();
      await expect(shell(page).alerts.severity('success')).toBeVisible();
      await expectNotPending(restart);
      expect(posts).toHaveLength(1);
    });
  });

  test('shows an error when no target device is configured', async ({ page, api, visitApp }) => {
    await createDashboard(api, device, { buttons: [restartButton(device)] });
    await visitDevice(page, visitApp, device);

    await button(page, 'Restart').click();
    await expect(shell(page).alerts.severity('danger')).toContainText(
      'No target device configured'
    );
  });

  test('configures a new button in the config form and saves it to the dashboard', async ({
    page,
    api,
    visitApp,
    reviewScreenshot,
  }) => {
    const dashboard = await createDashboard(api, device, {
      device: deviceRef(device),
      buttons: [],
    });

    await visitApp(`device/${device.id}`, { language: 'en', waitFor: DASHBOARD_READY });
    await shell(page).dashboard.editWidget(0);

    const config = page.locator('app-operations-widget-config');
    const hook = (name: string) => `[data-cy="operations-config--${name}"]`;
    const cfg = (name: string) => config.locator(hook(name));
    const configButton = (label: string) =>
      cfg('button').and(page.locator(`[data-label="${label}"]`));

    await cfg('add-first').click();
    // supported operations come from the device and are offered in a select
    await expect(cfg('operation')).toHaveValue('c8y_Command');
    await cfg('operation').selectOption('c8y_Restart');
    await cfg('label').fill('Reboot');
    await cfg('description').fill('Reboot it');
    await cfg('color').click();
    await cfg('color-option').and(page.locator('[data-value="btn-success"]')).click();
    await expect(cfg('color')).toContainText('btn-success');
    // the operation body editor seeds an `{{test}}` placeholder, which becomes a form field
    await expect(cfg('editor')).toBeAttached();
    await expect(cfg('placeholder-key')).toHaveValue('test');
    await cfg('placeholder-label').fill('Test value');
    // confirmation is only offered for buttons without placeholders
    await expect(cfg('confirmation')).toHaveCount(0);
    await cfg('add').click();
    await expect(cfg('button')).toHaveCount(2);
    // the button just added carries the default label
    await configButton('Your Button Label').locator(hook('delete')).click();
    await expect(cfg('button')).toHaveCount(1);
    await reviewScreenshot('operations-widget/config');
    await expectAccessible(page, 'app-operations-widget-config');

    const save = page.waitForRequest(
      (r) => r.method() === 'PUT' && path(r).endsWith(`/inventory/managedObjects/${dashboard.id}`)
    );

    await shell(page).widgetConfig.save();
    await shell(page).dashboard.save();

    const children = (await save).postDataJSON().c8y_Dashboard.children as Record<
      string,
      { config: { buttons: ButtonConfig[] } }
    >;
    const saved = Object.values(children)[0].config;

    expect(saved.buttons).toHaveLength(1);
    expect(saved.buttons[0]).toMatchObject({
      label: 'Reboot',
      description: 'Reboot it',
      operationFragment: 'c8y_Restart',
      buttonClasses: 'btn-success',
      showModal: false,
    });
    expect(saved.buttons[0].fields).toEqual([
      { key: 'test', path: 'c8y_Restart.example', label: 'Test value', type: 'input', options: [] },
    ]);
    expect(JSON.parse(saved.buttons[0].operationValue)).toHaveProperty('deviceId', device.id);
    // the configuration's preview copy of the widget lingers while the modal closes: the one on the dashboard
    await expect(
      page.locator(`c8y-widgets-dashboard ${BUTTON}[data-label="Reboot"]`)
    ).toContainText('Reboot');
  });
});
