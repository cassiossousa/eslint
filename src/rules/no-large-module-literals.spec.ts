import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-large-module-literals';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

const ruleTesterTs = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
});

const BIG_ARRAY = `const data = [${Array.from({ length: 16 }, (_, i) => i).join(',')}];`;
const BIG_OBJECT = `const data = {${Array.from({ length: 16 }, (_, i) => `k${i}: ${i}`).join(',')}};`;
const SMALL_ARRAY = `const data = [${Array.from({ length: 15 }, (_, i) => i).join(',')}];`;

ruleTester.run('no-large-module-literals', rule, {
  valid: [
    // At the boundary: exactly maxElements is allowed.
    SMALL_ARRAY,
    // Function/block-nested literals are exempt by construction.
    `function f() { const data = [${Array.from({ length: 20 }, (_, i) => i).join(',')}]; return data; }`,
    `if (x) { const data = {${Array.from({ length: 20 }, (_, i) => `k${i}: ${i}`).join(',')}}; }`,
    // Non-literal inits and small literals.
    `const data = getItems();`,
    `const data = [1, 2, 3];`,
    `const a = 1, b = 'two';`,
    // Module-level but not a literal: calls, templates, member access.
    `const data = items.map(String);`,
    'const data = `prefix-${value}`;',
    // Export default is not a variable declaration.
    `export default [${Array.from({ length: 20 }, (_, i) => i).join(',')}];`,
    // Class bodies and object methods are not module literals.
    `const obj = { method() { return [${Array.from({ length: 20 }, (_, i) => i).join(',')}]; } };`,
  ],
  invalid: [
    {
      code: BIG_ARRAY,
      errors: [{ messageId: 'largeLiteral' }],
    },
    {
      code: BIG_OBJECT,
      errors: [{ messageId: 'largeLiteral' }],
    },
    {
      code: `export const data = [${Array.from({ length: 16 }, (_, i) => i).join(',')}];`,
      errors: [{ messageId: 'largeLiteral' }],
    },
    {
      code: `let data = {${Array.from({ length: 16 }, (_, i) => `k${i}: ${i}`).join(',')}};`,
      errors: [{ messageId: 'largeLiteral' }],
    },
    {
      // Multi-declarator statements check each declarator.
      code: `const ok = [1], bad = [${Array.from({ length: 16 }, (_, i) => i).join(',')}];`,
      errors: [{ messageId: 'largeLiteral' }],
    },
    {
      // maxElements option tightens the threshold.
      code: SMALL_ARRAY,
      options: [{ maxElements: 10 }],
      errors: [{ messageId: 'largeLiteral' }],
    },
    {
      // Trailing commas do not add elements; 16 items still fail.
      code: `const data = [${'1,'.repeat(16)}];`,
      errors: [{ messageId: 'largeLiteral' }],
    },
  ],
});

ruleTesterTs.run('no-large-module-literals (typescript)', rule, {
  valid: [
    // TS wrappers around a small literal stay under the threshold.
    `const data = [1, 2, 3] as const;`,
    `const data = { a: 1 } satisfies Record<string, number>;`,
    `const data = ([1, 2, 3])!;`,
  ],
  invalid: [
    {
      // `as const` does not hide the literal from the check.
      code: `const data = [${Array.from({ length: 16 }, (_, i) => i).join(',')}] as const;`,
      errors: [{ messageId: 'largeLiteral' }],
    },
    {
      code: `const data = {${Array.from({ length: 16 }, (_, i) => `k${i}: ${i}`).join(',')}} satisfies Record<string, number>;`,
      errors: [{ messageId: 'largeLiteral' }],
    },
    {
      code: `export const data = ([${Array.from({ length: 16 }, (_, i) => i).join(',')}] as const)!;`,
      errors: [{ messageId: 'largeLiteral' }],
    },
  ],
});
