// Runs a plugin's Cypress suite against an emulated tenant instead of a real one:
// the ui-sdk mock serves the windy-dev world (mock/windy-dev.json, pulled from the
// tenant when missing — it is not committed) and the cockpit
// release build of the Web SDK version the workspace is on (root package.json →
// @c8y/ngx-components), the plugin's dev server proxies to it.
//   node scripts/e2e-mock.mts <plugin> [--open] [--browser=chrome] [--spec=<file>]
// E2E_MOCK_PORT / E2E_DEV_PORT override the ports from c8y-ui.json (parallel runs).
// E2E_SHELL_VERSION runs the plugin in another cockpit release (shell-compat.yml: the latest CD release),
// E2E_MOCK_GAPS=<file> lists the requests the mock does not emulate (endpoints or parameters it lacks).
// `cypress run` gets one spec file per process (see specFiles()); every file runs, the exit code is
// the first failure's.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readConfig, startProjectMock, writeConfig } from '@cumulocity-iot/ui-sdk';

const testDir = resolve(import.meta.dirname, '..');
const rootDir = resolve(testDir, '..');
const [plugin, ...rest] = process.argv.slice(2);
const open = rest.includes('--open');
const spec = rest.find((a) => a.startsWith('--spec='))?.split('=')[1];
const browser = rest.find((a) => a.startsWith('--browser='))?.split('=')[1] ?? 'chromium';
if (!plugin) {
  console.error('usage: e2e-mock.mts <plugin> [--open] [--browser=chrome]');
  process.exit(1);
}

// Follow the workspace's Web SDK version; the shell checksum for a new version is recorded on first download.
const rootPkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
const version: string = process.env.E2E_SHELL_VERSION || rootPkg.dependencies['@c8y/ngx-components'];
const config = readConfig(testDir);
if (config.version !== version) {
  config.version = version;
  writeConfig(testDir, config);
}
const mockPort = Number(process.env.E2E_MOCK_PORT ?? config.port);
const devPort = Number(process.env.E2E_DEV_PORT ?? config.devPort);

/**
 * The spec files of the run, relative to test/: those of `--spec` (comma-separated files or globs),
 * else those of the plugin config's spec patterns (the `cypress/e2e/…` literals it passes to
 * baseConfig()). Empty when the config names none: Cypress then picks the files itself.
 *
 * One `cypress run` per file: when a further spec file starts, Cypress 15.15 resets the browser
 * over CDP for the origin `*`, which Chromium 158 rejects: the Cypress server dies with
 * "Error: * is not a valid URL" (#147).
 */
function specFiles(): string[] {
  const patterns = spec
    ? spec.split(',').filter(Boolean)
    : [...readFileSync(resolve(testDir, `config/${plugin}.config.ts`), 'utf8').matchAll(/['"`](cypress\/e2e\/[^'"`]+)['"`]/g)].map((m) => m[1]);

  return [...new Set(patterns.flatMap((pattern) => globSync(pattern, { cwd: testDir })))].sort();
}

const run = (cmd: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = {}): ChildProcess =>
  spawn(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });

async function waitFor(url: string, timeoutMs: number): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await fetch(url).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`${url} did not come up within ${timeoutMs / 1000}s`);
}

if (!existsSync(resolve(testDir, config.world))) {
  console.log(`${config.world} missing, pulling it from windy-dev …`);
  const pull = spawnSync(process.execPath, [resolve(import.meta.dirname, 'pull-world.mts')], { stdio: 'inherit' });
  if (pull.status !== 0) process.exit(pull.status ?? 1);
}

const gaps = new Set<string>();
const project = await startProjectMock(testDir, {
  watch: false,
  port: mockPort,
  // gap: a documented endpoint (or parameter) the mock does not implement; plain 404/405s are what a tenant answers too
  onGap: (r) => {
    if (r.gap) gaps.add(`${r.status} ${r.method} ${r.path}${r.unhandled?.length ? ` (unhandled: ${r.unhandled.join(', ')})` : ''}`);
  },
});
const { mock } = project;
const world = mock.world();
const devUrl = `http://localhost:${devPort}`;
console.log(`mock ${mock.url} (cockpit ${version}, world ${config.world})`);

// The readiness check below cannot tell another server on the port from ours.
if (await fetch(devUrl).then(() => true, () => false)) {
  await project.close();
  console.error(`${devUrl} is already taken (a dev server left from an earlier run?); set E2E_DEV_PORT or stop it.`);
  process.exit(1);
}

// Its own process group: `pnpm exec` does not pass a signal on to `ng serve`, which otherwise
// keeps the port after the run and serves the next run's tests with a stale build.
const serve = spawn(
  'pnpm',
  ['exec', 'ng', 'serve', `plugin.${plugin}`, '--port', String(devPort), '--public-host', `localhost:${devPort}`, '-u', mock.url.replace('127.0.0.1', 'localhost')],
  { cwd: rootDir, stdio: 'inherit', env: process.env, detached: true }
);
const serveExited = new Promise<never>((_, fail) =>
  serve.once('exit', (c) => fail(new Error(`ng serve exited (${c}) before ${devUrl} was up: is port ${devPort} taken?`)))
);

let code = 1;
try {
  // A server that already holds the port would answer too: stop when ours exits instead.
  await Promise.race([waitFor(`${devUrl}/apps/cockpit/index.html`, 300_000), serveExited]);
  const cypress = (specArg: string | undefined): Promise<number> => {
    const child = run(
      'pnpm',
      ['-C', 'test', 'exec', '--', 'cypress', open ? 'open' : 'run', ...(open ? [] : ['--browser', browser]), '--config-file', `config/${plugin}.config.ts`, ...(specArg ? ['--spec', specArg] : [])],
      rootDir,
      {
        C8Y_CYPRESS_URL: devUrl,
        C8Y_SHELL_TARGET: 'cockpit',
        C8Y_TENANT: world.tenant.id,
        C8Y_USERNAME: world.currentUser,
        // Users without a password in the world accept any.
        C8Y_PASSWORD: process.env.C8Y_MOCK_PASSWORD ?? 'mock-password',
        C8Y_MOCK_URL: mock.url,
      }
    );
    return new Promise<number>((done) => child.on('exit', (c) => done(c ?? 1)));
  };
  const files = open ? [] : specFiles();
  if (files.length <= 1) {
    code = await cypress(files[0] ?? spec);
  } else {
    code = 0;
    const failed: string[] = [];
    for (const file of files) {
      console.log(`\n=== ${file} (${files.indexOf(file) + 1} of ${files.length})`);
      const result = await cypress(file);
      if (result !== 0) {
        failed.push(`${file} (exit ${result})`);
        if (code === 0) code = result;
      }
    }
    console.log(failed.length ? `\n${failed.length} of ${files.length} spec files failed:\n  ${failed.join('\n  ')}` : `\nall ${files.length} spec files passed`);
  }
} finally {
  try {
    process.kill(-serve.pid!, 'SIGTERM');
  } catch {
    // already gone
  }
  await project.close();
  if (process.env.E2E_MOCK_GAPS) writeFileSync(process.env.E2E_MOCK_GAPS, [...gaps].map((g) => `${g}\n`).join(''));
}
process.exit(code);
