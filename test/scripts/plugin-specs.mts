// What the CI workflows ask about the specs (the rule lives in specs.mts, shared with playwright.config.ts):
//   node scripts/plugin-specs.mts            the plugins that have a spec, as a JSON array (a job matrix)
//   node scripts/plugin-specs.mts <plugin>   that plugin's spec files, one path per line (relative to the repository root)
import { resolve } from 'node:path';
import { pluginSpecs, pluginsWithSpecs, readLayout } from './specs.mts';

const layout = readLayout(resolve(import.meta.dirname, '..'));
const [plugin] = process.argv.slice(2);

if (plugin) {
  for (const spec of pluginSpecs(plugin, layout)) console.log(`test/playwright/${spec}`);
} else {
  console.log(JSON.stringify(pluginsWithSpecs(layout)));
}
