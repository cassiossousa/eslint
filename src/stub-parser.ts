// Parser stub for files ESLint cannot parse (markdown, yaml, fixtures,
// ...). Filename/structural rules are parser-agnostic, but ESLint can
// only lint a file it can parse - this returns an empty Program so those
// rules see every linted file. Content rules never match non-JS files
// anyway (all are files-scoped), and `max-lines` is disabled for them in
// the recommended config because doc length is not a defect.

import type { Linter } from 'eslint';

export const stubParser: Linter.Parser = {
  parseForESLint: () => ({
    ast: {
      type: 'Program',
      body: [],
      sourceType: 'module',
      comments: [],
      tokens: [],
      range: [0, 0],
      loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } },
    },
  }),
};
