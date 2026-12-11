import { RuleTester } from 'eslint';
import rule from './no-test-only-exports';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

ruleTester.run('no-test-only-exports', rule, {
  valid: [
    // No marker comment - normal exports pass.
    `export const SETTINGS_KEY = 'settings';`,
    // Descriptive JSDoc without test markers passes.
    {
      code: `/** The storage key for persisted settings. */
             export const SETTINGS_KEY = 'settings';`,
    },
    // "@public" alone does not admit test-only intent.
    {
      code: `/** @public */
             export const PUBLIC_API = 1;`,
    },
    // Test-file paths are exempt wholesale.
    {
      code: `/** exported for specs */
             export const TEST_ONLY = 1;`,
      filename: 'src/api/settings.spec.ts',
    },
    // Testkit paths are exempt - helpers exist for specs.
    {
      code: `/** spec-only helper */
             export function helper() {}`,
      filename: 'src/testkit/fetchStub.ts',
    },
    {
      code: `/** test helper */
             export const helper = 1;`,
      filename: 'tests/helpers/setup.ts',
    },
    // Non-exported declarations are not this rule's concern.
    `const INTERNAL = 1;`,
    // Non-test marker comments pass.
    {
      code: `/** Used by the settings persistence flow. */
             export const KEY = 'k';`,
    },
    // A comment on the previous statement does not attach when another
    // statement sits between it and the export.
    {
      code: `const X = 1;
             // normal comment
             const Y = 2;
             export { Y };`,
    },
  ],
  invalid: [
    // The career-hub shape: "@public - exported for specs".
    {
      code: `/**
               * @public - exported for specs so they can assert the key.
               */
             export const SETTINGS_KEY = 'settings';`,
      errors: [
        {
          messageId: 'testOnlyExport',
          data: { name: 'SETTINGS_KEY' },
        },
      ],
    },
    // Line comment markers count too.
    {
      code: `// spec-only constant
             export const INTERNAL_KEY = 'k';`,
      errors: [{ messageId: 'testOnlyExport' }],
    },
    // "for tests" phrasing.
    {
      code: `/** Kept for tests. */
             export function resetCache() {}`,
      errors: [{ messageId: 'testOnlyExport' }],
    },
    // "test-only" adjective form.
    {
      code: `/** test-only export */
             export const HOOK = () => {};`,
      errors: [{ messageId: 'testOnlyExport' }],
    },
    // Export lists report the exported names.
    {
      code: `const a = 1, b = 2;
             /** for spec use */
             export { a, b };`,
      errors: [
        {
          messageId: 'testOnlyExport',
          data: { name: 'a, b' },
        },
      ],
    },
    // Default exports report the declared function name.
    {
      code: `/** exported for tests */
             export default function setup() {}`,
      errors: [
        {
          messageId: 'testOnlyExport',
          data: { name: 'setup' },
        },
      ],
    },
    // Anonymous default exports fall back to a placeholder.
    {
      code: `/** for spec use */
             export default 42;`,
      errors: [
        {
          messageId: 'testOnlyExport',
          data: { name: 'default' },
        },
      ],
    },
    // A marker comment on the line before an export list flags it.
    {
      code: `const X = 1;
             // exported for specs
             export { X };`,
      errors: [
        {
          messageId: 'testOnlyExport',
          data: { name: 'X' },
        },
      ],
    },
    // Custom marker regexes via options.
    {
      code: `/** __test_helper__ */
             export const HELPER = 1;`,
      options: [{ markers: ['__test_helper__'] }],
      errors: [{ messageId: 'testOnlyExport' }],
    },
  ],
});
