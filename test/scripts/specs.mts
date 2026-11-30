// Which spec files belong to which plugin. A spec is named `<plugin>.spec.ts` or `<plugin>-<area>.spec.ts`; when a
// package's name is a prefix of another's (kpi, kpi-widget), `kpi-widget.spec.ts` matches both patterns: the spec
// belongs to the package with the longest matching name. One rule for playwright.config.ts (what E2E_PLUGIN runs)
// and the CI workflows (plugin-specs.mts: which plugins have specs, and which files).
// No `import.meta` and no `__dirname` here: Playwright loads this file as CommonJS, Node as an ES module.
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const SPEC = '.spec.ts';

/** The folder names under packages/ and the file names in test/playwright. */
export interface SpecLayout {
  packages: string[];
  specs: string[];
}

/**
 * Reads the layout from disk.
 * @param testDir - The test/ folder (the one with playwright.config.ts)
 */
export function readLayout(testDir: string): SpecLayout {
  return {
    packages: readdirSync(resolve(testDir, '../packages')),
    specs: readdirSync(resolve(testDir, 'playwright')),
  };
}

/** The package a spec file belongs to: the longest package name `p` with `p.spec.ts` or `p-….spec.ts`. */
function specOwner(spec: string, packages: string[]): string | undefined {
  return packages
    .filter((p) => spec === `${p}${SPEC}` || spec.startsWith(`${p}-`))
    .sort((a, b) => b.length - a.length)[0];
}

/** The spec file names of one plugin, sorted. */
export function pluginSpecs(plugin: string, { packages, specs }: SpecLayout): string[] {
  return specs.filter((s) => s.endsWith(SPEC) && specOwner(s, packages) === plugin).sort();
}

/** The plugins that have at least one spec, sorted. */
export function pluginsWithSpecs(layout: SpecLayout): string[] {
  return layout.packages.filter((p) => pluginSpecs(p, layout).length > 0).sort();
}
