import { RuleTester } from 'eslint';
import rule from './no-lint-suppressions';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

const ALL_BUILT_INS = [
  'eslint-disable',
  'oxlint-disable',
  'biome-ignore',
  'prettier-ignore',
  '@ts-ignore',
  '@ts-expect-error',
  '@ts-nocheck',
];

ruleTester.run('no-lint-suppressions', rule, {
  valid: [
    'const s = "eslint-disable @ts-ignore";',
    "const t = 'biome-ignore prettier-ignore';",
    '// a normal comment mentioning nothing banned',
    '/* eslint-enable */\nconst x = 1;',
    'const x = 1; // eslint-env browser',
    {
      code: '// @ts-expect-error\nconst x = 1;',
      options: [{ allow: ['@ts-expect-error', 'prettier-ignore'] }],
    },
    {
      code: '// prettier-ignore\nconst x = {};',
      options: [{ allow: ['@ts-expect-error', 'prettier-ignore'] }],
    },
    {
      code: '// eslint-disable\nconst x = 1;',
      options: [{ allow: ['eslint-disable'] }],
    },
    {
      code: '// @ts-ignore\nconst x = 1;',
      options: [{ allow: ['@ts-ignore'] }],
    },
    {
      code: '// a normal comment\nconst x = 1;',
      options: [{ extra: ['eslint-suppress', 'noqa'] }],
    },
    {
      code: '// c.+ anything\nconst x = 1;',
      options: [{ allow: ['eslint-disable'], extra: ['c++'] }],
    },
    {
      code: '// eslint-disable\nconst x = 1;',
      options: [{ allow: ALL_BUILT_INS }],
    },
  ],
  invalid: [
    {
      code: '// eslint-disable-next-line no-console\nconst x = 1;',
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '/* eslint-disable */\nconst x = 1;',
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// oxlint-disable\nconst x = 1;',
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// biome-ignore lint: reason\nconst x = 1;',
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// prettier-ignore\nconst x = {};',
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// @ts-ignore\nconst x = 1;',
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// @ts-nocheck\nconst x = 1;',
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: 'const x = 1; // eslint-disable-line',
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// eslint-disable\nconst x = 1;',
      options: [{ allow: ['@ts-expect-error', 'prettier-ignore'] }],
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// @ts-ignore\nconst x = 1;',
      options: [{ allow: ['@ts-expect-error', 'prettier-ignore'] }],
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// eslint-suppress no-console\nconst x = 1;',
      options: [{ extra: ['eslint-suppress', 'noqa'] }],
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// noqa: F401\nconst x = 1;',
      options: [{ extra: ['eslint-suppress', 'noqa'] }],
      errors: [{ messageId: 'suppression' }],
    },
    {
      code: '// see c++ notes\nconst x = 1;',
      options: [{ allow: ['eslint-disable'], extra: ['c++'] }],
      errors: [{ messageId: 'suppression' }],
    },
  ],
});
