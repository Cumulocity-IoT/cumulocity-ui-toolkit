import { IManagedObject } from '@c8y/client';

declare global {
  namespace Cypress {
    interface Chainable {
      /**
       * Creates a device managed object (`c8y_IsDevice` added) through the inventory API
       * of the current auth (`cy.getAuth()` / `cy.login()`), yields the created object.
       */
      createDevice(options: Record<string, unknown>): Chainable<IManagedObject>;
      /**
       * Makes the device `deviceId` report `c8y_Availability` `status` in every inventory response
       * of the page (`GET /inventory/managedObjects…`: lists, child assets/devices, details).
       * The platform, and the tenant mock, derive `c8y_Availability` from
       * `c8y_RequiredAvailability` and the device's traffic and drop it from writes, so a test
       * cannot store it. Register before the page loads the inventory.
       *
       * `lastMessage` becomes `c8y_Availability.lastMessage`: an ISO 8601 string as given, a `Date`
       * as its `toISOString()`. Required and never taken from the clock, so a test controls how long
       * ago the device last reported, also under a frozen `cy.clock`.
       *
       * @example cy.stubAvailability(device.id, 'UNAVAILABLE', '2026-10-01T00:00:00.000Z');
       */
      stubAvailability(
        deviceId: string,
        status: 'AVAILABLE' | 'UNAVAILABLE',
        lastMessage: string | Date
      ): Chainable<null>;
    }
  }
}

/** Sets `availability` on every device object with `id` in a (parsed) response body. */
function setAvailability(node: unknown, id: string, availability: object): void {
  if (Array.isArray(node)) {
    node.forEach((item) => setAvailability(item, id, availability));
  } else if (node && typeof node === 'object') {
    const mo = node as Record<string, unknown>;

    // a full device object; plain references ({ id, name, self }) stay as they are
    if (String(mo['id']) === id && mo['c8y_IsDevice'] !== undefined) {
      mo['c8y_Availability'] = availability;
    }
    Object.values(mo).forEach((value) => setAvailability(value, id, availability));
  }
}

export function registerCommands(): void {
  Cypress.Commands.add('createDevice', (options: Record<string, unknown>) => {
    Cypress.log({ name: 'createDevice', message: String(options['name'] ?? '') });
    return cy
      .c8yclient((c) => c.inventory.create({ ...options, c8y_IsDevice: {} }))
      .then((response) => response.body as IManagedObject);
  });

  Cypress.Commands.add(
    'stubAvailability',
    (deviceId: string, status: 'AVAILABLE' | 'UNAVAILABLE', lastMessage: string | Date) => {
      const lastMessageIso = lastMessage instanceof Date ? lastMessage.toISOString() : lastMessage;

      Cypress.log({ name: 'stubAvailability', message: `${deviceId} ${status} ${lastMessageIso}` });
      const availability = { status, lastMessage: lastMessageIso };

      return cy.intercept({ method: 'GET', pathname: /\/inventory\/managedObjects(\/|$)/ }, (req) => {
        req.continue((res) => {
          if (typeof res.body === 'string') {
            // a JSON media type Cypress does not parse (application/vnd.com.nsn.cumulocity.*)
            try {
              const body: unknown = JSON.parse(res.body);

              setAvailability(body, deviceId, availability);
              res.body = JSON.stringify(body);
            } catch {
              // not JSON: nothing to stub
            }
          } else if (res.body && typeof res.body === 'object') {
            setAvailability(res.body, deviceId, availability);
          }
        });
      });
    }
  );
}
