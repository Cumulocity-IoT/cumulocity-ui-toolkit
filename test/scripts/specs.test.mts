import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { pluginSpecs, pluginsWithSpecs, readLayout } from './specs.mts';

const packages = ['kpi', 'kpi-widget', 'kpi-trend-widget', 'navigation-and-search', 'reminder', 'shared'];
const specs = [
  'kpi-widget.spec.ts',
  'kpi-trend-widget.spec.ts',
  'navigation-and-search-tree.spec.ts',
  'navigation-and-search-filter.spec.ts',
  'reminder.spec.ts',
  'selectors.ts',
  'support',
];

test('a plugin with only <plugin>.spec.ts or only <plugin>-<area>.spec.ts has specs', () => {
  assert.deepEqual(pluginSpecs('reminder', { packages, specs }), ['reminder.spec.ts']);
  assert.deepEqual(pluginSpecs('navigation-and-search', { packages, specs }), [
    'navigation-and-search-filter.spec.ts',
    'navigation-and-search-tree.spec.ts',
  ]);
});

test('a package whose name is a prefix of another does not take the other package\'s specs', () => {
  assert.deepEqual(pluginSpecs('kpi', { packages, specs }), []);
  assert.deepEqual(pluginSpecs('kpi-widget', { packages, specs }), ['kpi-widget.spec.ts']);
  assert.deepEqual(pluginSpecs('kpi', { packages, specs: [...specs, 'kpi.spec.ts', 'kpi-gauge.spec.ts'] }), [
    'kpi-gauge.spec.ts',
    'kpi.spec.ts',
  ]);
});

test('the plugins with specs: every package that owns one, none that does not', () => {
  assert.deepEqual(pluginsWithSpecs({ packages, specs }), ['kpi-trend-widget', 'kpi-widget', 'navigation-and-search', 'reminder']);
});

test('on this repository: the list is not empty, and every spec has an owner', () => {
  const layout = readLayout(resolve(import.meta.dirname, '..'));
  const plugins = pluginsWithSpecs(layout);

  assert.ok(plugins.length > 0);
  assert.deepEqual(
    plugins.flatMap((p) => pluginSpecs(p, layout)).sort(),
    layout.specs.filter((s) => s.endsWith('.spec.ts')).sort()
  );
});
