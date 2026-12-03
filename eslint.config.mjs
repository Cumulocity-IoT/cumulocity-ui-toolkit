import globals from 'globals';
import tsParser from '@typescript-eslint/parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import js from '@eslint/js';
import { FlatCompat } from '@eslint/eslintrc';
import eslintConfigPrettier from 'eslint-config-prettier';
// The ui-sdk's rules for Web SDK apps (c8y/no-unmanaged-subscribe); the deprecated HOOK_* tokens are blocked below.
import c8y from '@cumulocity-iot/ui-sdk/eslint';
import angularTemplate from '@angular-eslint/eslint-plugin-template';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

export default [
  {
    files: ['**/*.ts', '**/*.js'],
    // any additional configuration for these file types here
  },
  {
    ignores: [
      '.pnpmfile.cjs',
      '**/package.json',
      '**/package-lock.json',
      '**/node_modules',
      '**/dist',
      '**/main.ts',
      '**/bootstrap.ts',
      '**/polyfills.ts',
      '**/i18n.ts',
      '**/src/index.html',
      '**/test/playwright-results',
      '**/test/playwright-report',
      'karma.conf.js',
    ],
  },
  {
    languageOptions: {
      globals: {
        ...globals.browser,
      },

      parser: tsParser,
      ecmaVersion: 'latest',
      sourceType: 'module',

      parserOptions: {
        project: ['tsconfig.json'],
      },
    },
  },
  ...compat
    .extends(
      'eslint:recommended',
      'plugin:@typescript-eslint/recommended',
      'plugin:@typescript-eslint/recommended-requiring-type-checking',
      'plugin:prettier/recommended',
      'prettier'
    )
    .map((config) => ({
      ...config,
      files: ['**/*.ts'],
    })),
  {
    files: ['**/*.ts'],
    plugins: { c8y },

    rules: {
      'prettier/prettier': ['error'],

      // AP-09 of the ui-sdk's reviewing-code-quality skill: a subscribe() in a component, directive or pipe
      // without takeUntilDestroyed / takeUntil / take / first leaks when the view goes.
      'c8y/no-unmanaged-subscribe': 'warn',
      // AP-20: the HOOK_* tokens are deprecated; use hookTab, hookRoute, hookActionBar, hookWidget.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@c8y/ngx-components',
              importNames: ['HOOK_TABS', 'HOOK_ROUTE', 'HOOK_ACTION_BAR', 'HOOK_COMPONENTS'],
              message: 'The HOOK_* tokens are deprecated: use hookTab, hookRoute, hookActionBar, hookWidget (AP-20).',
            },
          ],
        },
      ],

      'no-console': [
        'error',
        {
          allow: ['warn', 'error'],
        },
      ],

      // Types are imported and re-exported with `type`: per-file compilers (Vite / esbuild /
      // OXC, ng's isolated mode) cannot see that a name is only a type. See AGENTS.md.
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports', disallowTypeAnnotations: false },
      ],
      '@typescript-eslint/consistent-type-exports': [
        'error',
        { fixMixedExportsWithInlineTypeSpecifier: true },
      ],
      // `import { type X } from 'm'` still loads `m` at runtime under verbatimModuleSyntax: a package that is only
      // a type source (json-schema) then has to be installed. `import type { X }` is erased.
      '@typescript-eslint/no-import-type-side-effects': 'warn',

      'no-unused-vars': 'off',
      'no-prototype-builtins': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          vars: 'all',
          args: 'none',
          // `const { dropped: _dropped, ...rest } = obj` is how a key is removed immutably
          ignoreRestSiblings: true,
        },
      ],

      'explicit-module-boundary-types': 'off',
      '@typescript-eslint/ban-ts-comment': 'warn',

      '@typescript-eslint/member-ordering': [
        'warn',
        {
          default: ['field', 'constructor', 'protected-method', 'public-method', 'private-method'],
        },
      ],

      '@/padding-line-between-statements': [
        'error',
        {
          blankLine: 'always',
          prev: '*',
          next: ['multiline-block-like', 'return'],
        },
        {
          blankLine: 'always',
          prev: ['import', 'export'],
          next: '*',
        },
        {
          blankLine: 'never',
          prev: 'import',
          next: 'import',
        },
        {
          blankLine: 'never',
          prev: 'export',
          next: 'export',
        },
        {
          blankLine: 'always',
          prev: ['const', 'let'],
          next: '*',
        },
        {
          blankLine: 'any',
          prev: ['const', 'let'],
          next: ['const', 'let', 'return'],
        },
        {
          blankLine: 'any',
          prev: '*',
          next: 'export',
        },
      ],

      '@/lines-between-class-members': [
        'error',
        'always',
        {
          exceptAfterSingleLine: true,
        },
      ],

      '@typescript-eslint/unbound-method': [
        'error',
        {
          ignoreStatic: true,
        },
      ],

      'brace-style': [
        'error',
        '1tbs',
        {
          allowSingleLine: false,
        },
      ],

      curly: 'error',

      '@typescript-eslint/no-require-imports': [
        'error',
        {
          allow: ['.png$'],
        },
      ],
    },
  },
  {
    // Spec files are linted (they are the bulk of the type-unsafe code otherwise),
    // but a handful of rules fight unavoidable test idioms:
    //  - stubbing a collaborator means casting a partial literal to its type;
    //  - `expect(service.method).toHaveBeenCalled()` deliberately passes an
    //    unbound reference, which is exactly what `unbound-method` forbids;
    //  - reaching into a private member to test it needs an `any` cast.
    // Everything else — prettier, unused vars, no-console, formatting — still applies.
    files: ['**/*.spec.ts'],

    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/unbound-method': 'off',
      // Jasmine's `describe`/`it` blocks are naturally long.
      '@typescript-eslint/member-ordering': 'off',
    },
  },
  // Templates: the .html files and the inline `template:` of components. The processor hands each
  // inline template to ESLint as a virtual `<file>.ts/<n>_inline-template-….html`, so the `**/*.html`
  // blocks below apply to both.
  {
    files: ['**/*.ts'],
    plugins: { '@angular-eslint/template': angularTemplate },
    processor: angularTemplate.processors['extract-inline-html'],
  },
  ...compat
    .extends(
      'plugin:@angular-eslint/template/recommended',
      'plugin:@angular-eslint/template/accessibility'
    )
    .map((config) => ({
      ...config,
      files: ['**/*.html'],
    })),
  {
    files: ['**/*.html'],
    rules: {
      // From the ui-sdk lint template (AP-27): a positive tabindex breaks the focus order (WCAG 2.4.3).
      '@angular-eslint/template/no-positive-tabindex': 'error',
    },
  },
  {
    // Baseline: templates that had accessibility findings when the rules were switched on
    // (2026-11-30). Reported as warnings (`pnpm exec eslint <file>`, `pnpm run lint` is --quiet);
    // fix a file, then remove it here. New templates get the rules as errors.
    files: [
      'packages/events-graph-widget/src/app/events-graph-widget/components/events-graph/events-graph.component.html',
      'packages/kpi-widget/src/app/kpi-widget/components/kpi-aggregator-widget/kpi-aggregator-widget.component.html',
      'packages/layered-map-widget/src/app/widget/layered-map/center-map/center-map-modal.component.html',
      'packages/layered-map-widget/src/app/widget/layered-map/layer-config/custom-base-layer-modal.component.ts/*.html',
      'packages/layered-map-widget/src/app/widget/layered-map/layered-map-widget-config.component.html',
      'packages/layered-map-widget/src/app/widget/layered-map/popover-config/popover-modal.component.html',
      'packages/navigation-and-search/src/app/asset-navigator/explorer-drawer.component.html',
      'packages/navigation-and-search/src/app/core/components/asset-tree/asset-tree-row.component.html',
      'packages/navigation-and-search/src/app/core/components/asset-tree/asset-tree.component.html',
      'packages/navigation-and-search/src/app/core/components/asset-tree/quick-access-panel.component.ts/*.html',
      'packages/navigation-and-search/src/app/core/components/asset-tree/quick-access-row.component.html',
      'packages/navigation-and-search/src/app/core/components/search-palette/search-palette.component.html',
      'packages/operations-widget/src/app/components/operations-widget/operations-widget.component.html',
      'packages/operations-widget/src/app/components/widget-config/operations-widget-config.component.html',
      'packages/release-notes/src/app/components/admin-modal/admin-modal.component.html',
      'packages/shared/src/components/_formly-fields/time-formly/time-formly.component.html',
      'packages/shared/src/components/auto-refresh/ps-auto-refresh.component.html',
      'packages/shared/src/components/image-gallery/image-gallery.component.html',
      'packages/smart-views/src/app/components/create-smart-view-configuration/create-smart-view-configuration-modal.component.html',
    ],
    rules: {
      '@angular-eslint/template/alt-text': 'warn',
      '@angular-eslint/template/click-events-have-key-events': 'warn',
      '@angular-eslint/template/interactive-supports-focus': 'warn',
      '@angular-eslint/template/label-has-associated-control': 'warn',
      '@angular-eslint/template/role-has-required-aria': 'warn',
    },
  },
  // No Prettier on templates yet: 56 .html files would need reformatting (they were not linted at
  // all until the accessibility rules came). Inline templates are formatted with their .ts file.
  eslintConfigPrettier,
];
