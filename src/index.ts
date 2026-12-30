// @cassioss/eslint-plugin - flat-config ESLint plugin.
//
// Shape follows published plugins (eslint-plugin-env-example et al.): a
// default-exported plugin object with `meta`, `rules`, and a self-contained
// `configs.recommended` that consumers spread into their flat config:
//
//   import cassiossPlugin from '@cassioss/eslint-plugin';
//   export default [...cassiossPlugin.configs.recommended];
//
// `recommended` covers generic scopes: AST rules over JS/TS sources,
// parser-agnostic filename rules over every linted file (`**`), and a stub
// parser so non-JS files can be linted for filename rules.

import type { ESLint, Linter } from 'eslint';
import packageJson from '../package.json';
import maxLeafConditions from './rules/max-leaf-conditions';
import noBooleanDispatch from './rules/no-boolean-dispatch';
import noDirectFetchStub from './rules/no-direct-fetch-stub';
import noDynamicEnvVar from './rules/no-dynamic-env-var';
import noFailureMasking from './rules/no-failure-masking';
import noFilenameNumberSuffix from './rules/no-filename-number-suffix';
import noInternalModuleMocks from './rules/no-internal-module-mocks';
import noLargeModuleLiterals from './rules/no-large-module-literals';
import noLintSuppressions from './rules/no-lint-suppressions';
import noNumberSuffix from './rules/no-number-suffix';
import noUnassertedActions from './rules/no-unasserted-actions';
import noUndeclaredEnvVar from './rules/no-undeclared-env-var';
import unicodeGuard from './rules/unicode-guard';
import { stubParser } from './stub-parser';

const plugin: ESLint.Plugin = {
  meta: {
    name: '@cassioss/eslint-plugin',
    version: packageJson.version,
    namespace: '@cassioss',
  },
  rules: {
    'max-leaf-conditions': maxLeafConditions,
    'no-boolean-dispatch': noBooleanDispatch,
    'no-lint-suppressions': noLintSuppressions,
    'no-filename-number-suffix': noFilenameNumberSuffix,
    'no-failure-masking': noFailureMasking,
    'no-number-suffix': noNumberSuffix,
    'no-undeclared-env-var': noUndeclaredEnvVar,
    'no-dynamic-env-var': noDynamicEnvVar,
    'no-internal-module-mocks': noInternalModuleMocks,
    'no-large-module-literals': noLargeModuleLiterals,
    'no-direct-fetch-stub': noDirectFetchStub,
    'no-unasserted-actions': noUnassertedActions,
    'unicode-guard': unicodeGuard,
  },
};

// Every lintable JS/TS extension at any depth, including root-level config
// files. Non-JS files are handled by the stub-parser block below.
const AST_RULE_SCOPE = ['**/*.{cjs,js,jsx,mjs,cts,mts,ts,tsx}'];

const recommended: Linter.Config[] = [
  {
    name: '@cassioss/eslint-plugin/local-rules',
    files: AST_RULE_SCOPE,
    plugins: { '@cassioss': plugin },
    rules: {
      '@cassioss/max-leaf-conditions': 'error',
      '@cassioss/no-boolean-dispatch': 'error',
      '@cassioss/no-lint-suppressions': 'error',
      '@cassioss/no-large-module-literals': 'error',
      '@cassioss/no-number-suffix': 'error',
      '@cassioss/no-undeclared-env-var': 'error',
      '@cassioss/no-dynamic-env-var': 'error',
      '@cassioss/unicode-guard': 'error',
    },
  },
  {
    // Spec-file rules detect Jest/Vitest shapes syntactically; the
    // e2e-spec-exemption block below turns them off for e2e layouts.
    name: '@cassioss/eslint-plugin/spec-file-rules',
    files: ['**/*.spec.*', '**/*.test.*'],
    plugins: { '@cassioss': plugin },
    rules: {
      '@cassioss/no-internal-module-mocks': 'error',
      '@cassioss/no-direct-fetch-stub': 'error',
      '@cassioss/no-unasserted-actions': 'error',
    },
  },
  {
    // E2E specs share the *.spec.* glob but are not Jest/RTL theater:
    // Playwright's page.locator/route/expect APIs make every spec-file
    // rule here a false-positive machine. Consumers with other e2e
    // layouts can re-enable rules per-file after this block.
    name: '@cassioss/eslint-plugin/e2e-spec-exemption',
    files: ['**/e2e/**', '**/*.e2e.*'],
    plugins: { '@cassioss': plugin },
    rules: {
      '@cassioss/no-internal-module-mocks': 'off',
      '@cassioss/no-direct-fetch-stub': 'off',
      '@cassioss/no-unasserted-actions': 'off',
    },
  },
  {
    // Filename rules are parser-agnostic: `**` gives the check every
    // linted file, JS or not (`**/*` does not match nested paths in flat
    // config). Consumers add rule options (e.g. `allow`) in a later
    // config entry - see docs/rules/no-filename-number-suffix.md.
    name: '@cassioss/eslint-plugin/no-filename-number-suffix',
    files: ['**'],
    plugins: { '@cassioss': plugin },
    rules: { '@cassioss/no-filename-number-suffix': 'error' },
  },
  {
    // Parser-agnostic failure-masking checks: AST rules cover JS/TS catch
    // and promise handlers; the same rule text-scans workflows, shell,
    // hooks, package.json, and inline HTML through the stub parser.
    name: '@cassioss/eslint-plugin/no-failure-masking',
    files: ['**'],
    plugins: { '@cassioss': plugin },
    rules: { '@cassioss/no-failure-masking': 'error' },
  },
  {
    // Non-JS files still need a parser to be linted at all. The stub gives
    // them an empty Program so parser-agnostic rules see every file;
    // content rules never match them. `max-lines` is the one universal
    // rule consumers enable - doc length is not a defect.
    name: '@cassioss/eslint-plugin/non-js-stub-parser',
    files: ['**'],
    ignores: ['**/*.{cjs,js,jsx,mjs,cts,mts,ts,tsx}'],
    languageOptions: { parser: stubParser },
    rules: {
      'max-lines': 'off',
      // Text-scanning core rules are meaningless on non-JS files - docs
      // legitimately contain irregular whitespace (e.g. a rule doc that
      // tabulates U+2000-U+200A itself).
      'no-irregular-whitespace': 'off',
      'no-trailing-spaces': 'off',
      'eol-last': 'off',
      'unicode-bom': 'off',
    },
  },
];

plugin.configs = { recommended };

export default plugin;
