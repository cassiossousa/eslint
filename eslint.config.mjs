import js from '@eslint/js';
import eslintPlugin from 'eslint-plugin-eslint-plugin';
import n from 'eslint-plugin-n';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**', '.standards/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintPlugin.configs.recommended,
  n.configs['flat/recommended'],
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
