import { type ESLint, Linter, RuleTester } from 'eslint';
import rule from './max-leaf-conditions';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

ruleTester.run('max-leaf-conditions', rule, {
  valid: [
    'const x = a && b;',
    'const x = a || b || c || d;',
    'const x = a ?? b ?? c ?? d;',
    'const x = (a && b) || (c && d);',
    'const x = a && (b || c);',
    'f(a && b && c && d);',
    {
      code: 'const x = a || b || c;',
      options: [{ maxOperands: 3 }],
    },
    {
      // Disabled operators are opaque: no enabled node exists to root a count.
      code: 'const x = a && b && c && d && e;',
      options: [{ operators: ['||'] }],
    },
    {
      // A disabled && group counts as one leaf under an enabled || root.
      code: 'const x = (a && b && c && d && e) || f;',
      options: [{ operators: ['||'] }],
    },
    {
      code: 'const x = a || b || c || d || e;',
      options: [{ operators: ['&&'] }],
    },
    {
      // ?? chains are only counted when ?? is enabled.
      code: 'const x = a ?? b ?? c ?? d ?? e;',
      options: [{ operators: ['&&', '||'] }],
    },
    // Dispatch operands within budget count honestly and pass.
    'const x = ok && [a, b].some(Boolean);',
    'const x = ok && arr.some(pred) && other;',
    'const x = ok && items.map(f).includes(true);',
    'const x = ok && [a, b, c].includes(id);',
  ],
  invalid: [
    {
      code: 'const x = a && b && c && d && e;',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 5, max: 4 },
        },
      ],
    },
    {
      code: 'const x = a || b || c || d || e;',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 5, max: 4 },
        },
      ],
    },
    {
      code: 'const x = a ?? b ?? c ?? d ?? e;',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 5, max: 4 },
        },
      ],
    },
    {
      // Mixed enabled operators flatten into one leaf count.
      code: 'const x = (a && b && c && d) || (e && f && g && h);',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 8, max: 4 },
        },
      ],
    },
    {
      code: 'const x = a && (b || c || d || e || f);',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 6, max: 4 },
        },
      ],
    },
    {
      code: 'const x = (a ?? b) || c || d || e || f;',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 6, max: 4 },
        },
      ],
    },
    {
      code: 'const x = (a || b) || c || d || e;',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 5, max: 4 },
        },
      ],
    },
    {
      code: 'const x = a && b && c && d && e;\nconst y = p || q || r || s || t;',
      errors: [
        { messageId: 'tooManyLeafConditions' },
        { messageId: 'tooManyLeafConditions' },
      ],
    },
    {
      code: 'const x = a || b || c || d;',
      options: [{ maxOperands: 3 }],
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 4, max: 3 },
        },
      ],
    },
    {
      code: 'const x = a && b;',
      options: [{ maxOperands: 1 }],
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 2, max: 1 },
        },
      ],
    },
    {
      // Enabling ?? joins the ?? group into the || root's leaf count.
      code: 'const x = (a ?? b ?? c ?? d ?? e) || f;',
      options: [{ operators: ['||', '??'] }],
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 6, max: 4 },
        },
      ],
    },
    {
      // A disabled operator inside an enabled chain is one opaque leaf.
      code: 'const x = (a && b && c && d && e) || f || g || h || i;',
      options: [{ operators: ['||'] }],
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 5, max: 4 },
        },
      ],
    },
    {
      // .some()/.every() over an array literal contribute their element
      // count - the dispatch IS an OR/AND over the elements.
      code: 'const x = ready && [p(), q(), r(), s(), t()].some(Boolean);',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 6, max: 4 },
        },
      ],
    },
    {
      code: 'const x = ok && [p(), q(), r(), s()].every(Boolean) && done;',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 6, max: 4 },
        },
      ],
    },
    {
      // .includes(true|false) on an array literal counts its elements.
      code: 'const x = [p(), q(), r(), s(), t()].includes(true) || fallback;',
      errors: [
        {
          messageId: 'tooManyLeafConditions',
          data: { count: 6, max: 4 },
        },
      ],
    },
  ],
});

function lintWithOptions(options: unknown) {
  const linter = new Linter();
  return linter.verify('const x = a && b;', [
    {
      files: ['**'],
      plugins: {
        '@cassioss': {
          rules: { 'max-leaf-conditions': rule },
        } as ESLint.Plugin,
      },
      rules: {
        '@cassioss/max-leaf-conditions': ['error', options],
      },
    },
  ]);
}

describe('max-leaf-conditions schema validation', () => {
  it.each([0, -2, 1.5, 'three'])(
    'rejects invalid maxOperands %p at config validation',
    (maxOperands) => {
      expect(() => lintWithOptions({ maxOperands })).toThrow();
    },
  );

  it.each([
    { operators: [] },
    { operators: ['xor'] },
    { operators: '||' },
    { operators: [1] },
  ])('rejects invalid operators %p at config validation', (options) => {
    expect(() => lintWithOptions(options)).toThrow();
  });
});
