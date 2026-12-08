import { Linter, RuleTester, type ESLint } from 'eslint';
import rule from './no-long-conditional-chains';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

ruleTester.run('no-long-conditional-chains', rule, {
  valid: [
    'const x = a || b;',
    'const x = a || b || c || d || e;',
    'const x = (a && b) || (c && d) || (e && f);',
    'const x = a ?? b ?? c ?? d ?? e ?? f;',
    'f(a || b || c || d || e);',
    {
      code: 'const x = a || b || c;',
      options: [{ maxOperands: 3 }],
    },
    {
      code: 'const x = a || b || c || d || e;',
      options: [{ maxOperands: 5 }],
    },
  ],
  invalid: [
    {
      code: 'const x = a || b || c || d || e || f;',
      errors: [
        {
          messageId: 'tooManyOperands',
          data: { count: 6, max: 5 },
        },
      ],
    },
    {
      code: 'const x = a || (b || c) || d || e || f;',
      errors: [
        {
          messageId: 'tooManyOperands',
          data: { count: 6, max: 5 },
        },
      ],
    },
    {
      code: 'const x = a && (b || c || d || e || f || g);',
      errors: [
        {
          messageId: 'tooManyOperands',
          data: { count: 6, max: 5 },
        },
      ],
    },
    {
      code: 'const x = a || (b && c) || d || e || f || g;',
      errors: [
        {
          messageId: 'tooManyOperands',
          data: { count: 6, max: 5 },
        },
      ],
    },
    {
      code: 'const x = a || b || c || d || e || f;\nconst y = p || q || r || s || t || u;',
      errors: [
        { messageId: 'tooManyOperands' },
        { messageId: 'tooManyOperands' },
      ],
    },
    {
      code: 'const x = (a || b) || c || d || e || f || g;',
      errors: [{ messageId: 'tooManyOperands' }],
    },
    {
      code: 'const x = a || b || c || d || e;',
      options: [{ maxOperands: 3 }],
      errors: [
        {
          messageId: 'tooManyOperands',
          data: { count: 5, max: 3 },
        },
      ],
    },
    {
      code: 'const x = a || b;',
      options: [{ maxOperands: 1 }],
      errors: [
        {
          messageId: 'tooManyOperands',
          data: { count: 2, max: 1 },
        },
      ],
    },
  ],
});

function lintWithOptions(options: unknown) {
  const linter = new Linter();
  return linter.verify('const x = a || b;', [
    {
      files: ['**'],
      plugins: {
        '@cassioss': {
          rules: { 'no-long-conditional-chains': rule },
        } as ESLint.Plugin,
      },
      rules: {
        '@cassioss/no-long-conditional-chains': ['error', options],
      },
    },
  ]);
}

describe('no-long-conditional-chains schema validation', () => {
  it.each([0, -2, 1.5, 'three'])(
    'rejects invalid maxOperands %p at config validation',
    (maxOperands) => {
      expect(() => lintWithOptions({ maxOperands })).toThrow();
    },
  );
});
