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
import noDynamicEnvVar from './rules/no-dynamic-env-var';
import noFilenameNumberSuffix from './rules/no-filename-number-suffix';
import noLintSuppressions from './rules/no-lint-suppressions';
import noNonAsciiSymbols from './rules/no-non-ascii-symbols';
import noNumberSuffix from './rules/no-number-suffix';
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
    'no-non-ascii-symbols': noNonAsciiSymbols,
    'no-filename-number-suffix': noFilenameNumberSuffix,
    'no-number-suffix': noNumberSuffix,
    'no-undeclared-env-var': noUndeclaredEnvVar,
    'no-dynamic-env-var': noDynamicEnvVar,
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
      '@cassioss/no-non-ascii-symbols': 'error',
      '@cassioss/no-number-suffix': 'error',
      '@cassioss/no-undeclared-env-var': 'error',
      '@cassioss/no-dynamic-env-var': 'warn',
      '@cassioss/unicode-guard': 'error',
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
    // Non-JS files still need a parser to be linted at all. The stub gives
    // them an empty Program so parser-agnostic rules see every file;
    // content rules never match them. `max-lines` is the one universal
    // rule consumers enable - doc length is not a defect.
    name: '@cassioss/eslint-plugin/non-js-stub-parser',
    files: ['**'],
    ignores: ['**/*.{cjs,js,jsx,mjs,cts,mts,ts,tsx}'],
    languageOptions: { parser: stubParser },
    rules: { 'max-lines': 'off' },
  },
];

plugin.configs = { recommended };

export default plugin;
