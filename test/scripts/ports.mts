// Is a local port free: for a run that starts right after another on the same ports (e2e-mock.mts).
import { createServer } from 'node:net';

// The mock binds 127.0.0.1, `ng serve` binds `localhost`, which is ::1 on many machines, and another program may
// listen on all addresses (`*:9001`), where a browser's `localhost` can reach it instead of the dev server. Binding
// a loopback address next to such a wildcard listener succeeds on macOS, so the wildcards are probed as well: a port
// is free when it can be bound on each of them.
const LOOPBACK = ['127.0.0.1', '::1', '0.0.0.0', '::'];

const bindable = (port: number, host: string) =>
  new Promise<boolean>((done) => {
    const probe = createServer();

    // only "in use" counts: a machine without IPv6 answers EADDRNOTAVAIL for ::1, and nothing can hold the port there
    probe.once('error', (e: NodeJS.ErrnoException) => done(e.code !== 'EADDRINUSE'));
    probe.listen(port, host, () => probe.close(() => done(true)));
  });

export async function portFree(port: number): Promise<boolean> {
  for (const host of LOOPBACK) if (!(await bindable(port, host))) return false;

  return true;
}

export async function waitForPortFree(port: number, timeoutMs: number): Promise<void> {
  const end = Date.now() + timeoutMs;

  while (!(await portFree(port))) {
    if (Date.now() > end) throw new Error(`port ${port} is still taken after ${timeoutMs / 1000}s`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}
