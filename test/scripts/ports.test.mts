import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:net';
import { test } from 'node:test';
import { portFree } from './ports.mts';

/** Listens on `host` at a port the system picks; `undefined` where the host has no such address (no IPv6). */
const listen = (host: string) =>
  new Promise<Server | undefined>((done) => {
    const server = createServer();

    server.once('error', () => done(undefined));
    server.listen(0, host, () => done(server));
  });
const portOf = (server: Server) => (server.address() as { port: number }).port;
const close = (server: Server) => new Promise((done) => server.close(done));

test('a port nobody listens on is free', async () => {
  const server = (await listen('127.0.0.1'))!;
  const port = portOf(server);

  await close(server);
  assert.equal(await portFree(port), true);
});

test('a port taken on 127.0.0.1 is not free', async (t) => {
  const server = (await listen('127.0.0.1'))!;

  t.after(() => close(server));
  assert.equal(await portFree(portOf(server)), false);
});

// `ng serve` binds `localhost`, which is ::1 on many machines: the port is taken although 127.0.0.1 is not.
test('a port taken on ::1 only is not free', async (t) => {
  const server = await listen('::1');

  if (!server) return t.skip('no IPv6 loopback on this machine');
  t.after(() => close(server));
  assert.equal(await portFree(portOf(server)), false);
});

// Another program listening on all addresses (`*:9001`, e.g. a dev tool started with `--port 9001`): a browser's
// `localhost` may reach it instead of the dev server, although binding the loopback addresses still succeeds.
for (const host of ['::', '0.0.0.0']) {
  test(`a port taken on all addresses (${host}) is not free`, async (t) => {
    const server = await listen(host);

    if (!server) return t.skip(`cannot listen on ${host} on this machine`);
    t.after(() => close(server));
    assert.equal(await portFree(portOf(server)), false);
  });
}
