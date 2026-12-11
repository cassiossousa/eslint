import type { Linter } from 'eslint';
import packageJson from '../package.json';
import plugin from './index';

function recommendedConfigs(): Linter.Config[] {
  const recommended = plugin.configs?.recommended;
  return Array.isArray(recommended) ? (recommended as Linter.Config[]) : [];
}

const meta = plugin.meta as
  { name?: string; version?: string; namespace?: string } | undefined;

describe('@cassioss/eslint-plugin', () => {
  it('exposes plugin metadata matching package.json', () => {
    expect(meta).toMatchObject({
      name: '@cassioss/eslint-plugin',
      version: packageJson.version,
      namespace: '@cassioss',
    });
  });

  it('exposes all local rules', () => {
    expect(new Set(Object.keys(plugin.rules ?? {}))).toEqual(
      new Set([
        'max-leaf-conditions',
        'no-boolean-dispatch',
        'no-lint-suppressions',
        'no-filename-number-suffix',
        'no-number-suffix',
        'no-undeclared-env-var',
        'no-dynamic-env-var',
        'no-presence-only-tests',
        'no-internal-module-mocks',
        'no-direct-fetch-stub',
        'no-unasserted-actions',
        'no-duplicate-assertions',
        'no-dom-method-spies',
        'no-test-only-exports',
        'unicode-guard',
      ]),
    );
  });

  it('ships a recommended config that enables every rule it exports', () => {
    const enabledRules = recommendedConfigs().flatMap((c) =>
      Object.keys(c.rules ?? {}),
    );
    const localRules = recommendedConfigs().find(
      (c) => c.name === '@cassioss/eslint-plugin/local-rules',
    );
    expect(localRules?.plugins?.['@cassioss']).toBeDefined();
    expect(localRules?.rules).toEqual({
      '@cassioss/max-leaf-conditions': 'error',
      '@cassioss/no-boolean-dispatch': 'error',
      '@cassioss/no-lint-suppressions': 'error',
      '@cassioss/no-number-suffix': 'error',
      '@cassioss/no-undeclared-env-var': 'error',
      '@cassioss/no-dynamic-env-var': 'error',
      '@cassioss/unicode-guard': 'error',
      '@cassioss/no-test-only-exports': 'error',
    });
    for (const ruleId of Object.keys(plugin.rules ?? {})) {
      expect(enabledRules).toContain(`@cassioss/${ruleId}`);
    }
  });

  it('scopes test-theater rules to spec/test files', () => {
    const block = recommendedConfigs().find(
      (c) => c.name === '@cassioss/eslint-plugin/spec-file-rules',
    );
    expect(block?.files).toEqual(['**/*.spec.*', '**/*.test.*']);
    expect(block?.plugins?.['@cassioss']).toBeDefined();
    expect(block?.rules).toEqual({
      '@cassioss/no-presence-only-tests': 'error',
      '@cassioss/no-internal-module-mocks': 'error',
      '@cassioss/no-direct-fetch-stub': 'error',
      '@cassioss/no-unasserted-actions': 'error',
      '@cassioss/no-duplicate-assertions': 'error',
      '@cassioss/no-dom-method-spies': 'error',
    });
  });

  it('exempts e2e specs from the test-theater rules', () => {
    const configs = recommendedConfigs();
    const specBlock = configs.findIndex(
      (c) => c.name === '@cassioss/eslint-plugin/spec-file-rules',
    );
    const e2eBlock = configs.find(
      (c) => c.name === '@cassioss/eslint-plugin/e2e-spec-exemption',
    );
    // Flat config resolves later entries first - the exemption must sit
    // after spec-file-rules to override it for e2e paths.
    expect(configs.indexOf(e2eBlock as Linter.Config)).toBeGreaterThan(
      specBlock,
    );
    expect(e2eBlock?.files).toEqual(['**/e2e/**', '**/*.e2e.*']);
    expect(e2eBlock?.plugins?.['@cassioss']).toBeDefined();
    expect(e2eBlock?.rules).toEqual({
      '@cassioss/no-presence-only-tests': 'off',
      '@cassioss/no-internal-module-mocks': 'off',
      '@cassioss/no-direct-fetch-stub': 'off',
      '@cassioss/no-unasserted-actions': 'off',
      '@cassioss/no-duplicate-assertions': 'off',
      '@cassioss/no-dom-method-spies': 'off',
    });
  });

  it('scopes no-filename-number-suffix to every linted file, options left to consumers', () => {
    const block = recommendedConfigs().find(
      (c) => c.name === '@cassioss/eslint-plugin/no-filename-number-suffix',
    );
    expect(block?.files).toEqual(['**']);
    expect(block?.rules?.['@cassioss/no-filename-number-suffix']).toBe('error');
  });

  it('ships a stub parser so non-JS files reach parser-agnostic rules', () => {
    const block = recommendedConfigs().find(
      (c) => c.name === '@cassioss/eslint-plugin/non-js-stub-parser',
    );
    expect(block?.files).toEqual(['**']);
    expect(block?.languageOptions?.parser).toBeDefined();
    expect(block?.rules?.['max-lines']).toBe('off');
  });
});
