import cassiossPlugin from '@cassioss/eslint-plugin';
import js from '@eslint/js';
import eslintPlugin from 'eslint-plugin-eslint-plugin';
import n from 'eslint-plugin-n';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // Vendored dev-standards infrastructure is canonical upstream content:
    // the drift gate polices it, upstream specs cover it, and this repo's
    // eslint config is not the right lint for gate scripts. The submodule
    // itself must never be linted.
    ignores: [
      'dist/**',
      'coverage/**',
      'node_modules/**',
      '.standards/**',
      'scripts/**',
      'orchestrators/**',
      'lint-staged.config.mjs',
      'commitlint.config.mjs',
      // Husky internals are gitignored generated files, not source.
      '**/.husky/_/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintPlugin.configs.recommended,
  n.configs['flat/recommended'],
  // Dogfood: this repo lints itself with its own published rules. The
  // import resolves through package self-reference to dist/, so `lint`
  // builds first - see package.json.
  ...cassiossPlugin.configs.recommended,
  {
    // Node's Buffer API name - cannot be renamed, so the numeric-suffix
    // rule exempts it by exact name.
    files: ['**/*.{cjs,js,jsx,mjs,cts,mts,ts,tsx}'],
    rules: {
      '@cassioss/no-number-suffix': ['error', { allow: ['swap16'] }],
    },
  },
  {
    // Vendored dev-standards example - the upstream-owned filename cannot
    // be renamed downstream without tripping the drift gate.
    files: ['.devin/hooks.v1.example.json'],
    rules: {
      '@cassioss/no-filename-number-suffix': [
        'error',
        { allow: ['.devin/hooks.v1.example.json'] },
      ],
    },
  },
  {
    // TypeScript resolution (tsc/tsup) owns relative-import checking; the n
    // plugin cannot resolve extensionless TS specifiers.
    files: ['**/*.ts'],
    rules: {
      'n/no-missing-import': 'off',
    },
  },
  {
    files: ['**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
    languageOptions: {
      globals: globals.node,
    },
  },
);
