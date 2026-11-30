// Is a local port free: for a run that starts right after another on the same ports (e2e-mock.mts).
import { createServer } from 'node:net';

// The mock binds 127.0.0.1, `ng serve` binds `localhost`, which is ::1 on many machines: a port is free when
// neither loopback address has it.
const LOOPBACK = ['127.0.0.1', '::1'];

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
