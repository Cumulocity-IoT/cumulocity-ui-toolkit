// Requests in flight and failing requests: the states the tenant mock never produces by itself (it answers at once
// and always succeeds). For races (a slow answer, two answers in the wrong order), double submission, and error
// handling.
import { expect, type Locator, type Page, type Request } from '@playwright/test';

/** Which requests a helper applies to (`r.method()`, `new URL(r.url()).pathname`, …). */
export type RequestMatch = (request: Request) => boolean;

export interface HeldRequests {
  /** Every matching request the page sent, the held ones included, in order. */
  requests: Request[];
  /** Lets the held requests through (and every later one): they get the mock's answer. */
  release(): void;
}

/**
 * Holds every matching request until `release()`: the state while the request is in flight (a pending button, a
 * spinner, a second click). `requests` counts what the page sent.
 * @param page - The page
 * @param match - The requests to hold
 */
export async function holdRequests(page: Page, match: RequestMatch): Promise<HeldRequests> {
  const requests: Request[] = [];
  let release!: () => void;
  const released = new Promise<void>((done) => (release = done));

  page.on('request', (r) => match(r) && requests.push(r));
  await page.route('**/*', async (route) => {
    if (match(route.request())) await released;
    await route.fallback();
  });

  return { requests, release };
}

/**
 * Lets the matching requests through one at a time in the order the test chooses: `answer(i)` releases the i-th
 * matching request (0-based, in the order the page sent them). For "the older answer arrives last".
 * @param page - The page
 * @param match - The requests to order
 */
export async function orderRequests(
  page: Page,
  match: RequestMatch
): Promise<{ requests: Request[]; answer(index: number): void }> {
  const requests: Request[] = [];
  const gates: Array<() => void> = [];
  const opened = new Set<number>();
  const gate = (i: number) =>
    new Promise<void>((done) => {
      if (opened.has(i)) done();
      else gates[i] = done;
    });

  await page.route('**/*', async (route) => {
    if (!match(route.request())) return route.fallback();
    const i = requests.push(route.request()) - 1;

    await gate(i);
    await route.fallback();
  });

  return {
    requests,
    answer(index) {
      opened.add(index);
      gates[index]?.();
    },
  };
}

/**
 * Answers the matching requests with an error instead of the mock's answer (`times`: the first n only, then the mock
 * answers again). Returns the requests it failed.
 * @param page - The page
 * @param match - The requests to fail
 * @param options - `status` (default 500), `times` (default: all), `body` (default `{}`)
 */
export async function failRequests(
  page: Page,
  match: RequestMatch,
  options: { status?: number; times?: number; body?: unknown } = {}
): Promise<Request[]> {
  const failed: Request[] = [];
  const { status = 500, times = Infinity, body = {} } = options;

  await page.route('**/*', async (route) => {
    if (!match(route.request()) || failed.length >= times) return route.fallback();
    failed.push(route.request());
    await route.fulfill({ status, json: body });
  });

  return failed;
}

/** `request.method()` and the path's ending, the usual match: `is('POST', '/devicecontrol/operations')`. */
export const is =
  (method: string, pathEnd: string | RegExp): RequestMatch =>
  (r) => {
    const path = new URL(r.url()).pathname;

    return (
      r.method() === method &&
      (typeof pathEnd === 'string' ? path.endsWith(pathEnd) : pathEnd.test(path))
    );
  };

/** A button in the pending state (`PendingActionDirective` of the shared library): disabled, `btn-pending`, `aria-busy`. */
export async function expectPending(button: Locator): Promise<void> {
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute('aria-busy', 'true');
  await expect(button).toHaveClass(/\bbtn-pending\b/);
}

/** A button back from the pending state. */
export async function expectNotPending(button: Locator): Promise<void> {
  await expect(button).toBeEnabled();
  await expect(button).not.toHaveAttribute('aria-busy', /.*/);
  await expect(button).not.toHaveClass(/\bbtn-pending\b/);
}
