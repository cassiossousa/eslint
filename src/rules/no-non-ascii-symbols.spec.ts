import { Linter, RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-non-ascii-symbols';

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

ruleTester.run('no-non-ascii-symbols', rule, {
  valid: [
    { code: 'const a = 1;\n' },
    // Non-ASCII letters, numbers, and combining marks stay allowed.
    { code: "const s = 'Cássio';\n" },
    { code: "const s = 'construção';\n" },
    { code: "const s = '日本語';\n" },
    { code: "const s = 'café';\n" },
    { code: 'const s = "naïve";\n' },
    // Tab, LF, CR are allowed control characters.
    { code: 'const a = 1;\t\r\nconst b = 2;\n' },
    // `allow` exempts code points, literal or U+XXXX notation.
    {
      code: "const s = '© 2026';\nconst t = '⭐';\n",
      options: [{ allow: ['©', 'U+2B50'] }],
    },
  ],
  invalid: [
    // Typography table: dashes.
    {
      code: '// a — b\nconst x = 1;\n',
      output: '// a -- b\nconst x = 1;\n',
      errors: [{ messageId: 'nonAsciiSymbolFixed' }],
    },
    {
      code: "const s = 'a–b';\n",
      output: "const s = 'a-b';\n",
      errors: [{ messageId: 'nonAsciiSymbolFixed' }],
    },
    // Arrows and ellipsis.
    {
      code: "const s = 'a → b … c';\n",
      output: "const s = 'a -> b ... c';\n",
      errors: [
        { messageId: 'nonAsciiSymbolFixed' },
        { messageId: 'nonAsciiSymbolFixed' },
      ],
    },
    // Section sign maps to a plain dash.
    {
      code: '// see AGENTS.md §3\nconst x = 1;\n',
      output: '// see AGENTS.md -3\nconst x = 1;\n',
      errors: [{ messageId: 'nonAsciiSymbolFixed' }],
    },
    // Spaces and invisible format characters.
    {
      code: "const s = 'a b';\nconst t = 'x​y';\n",
      output: "const s = 'a b';\nconst t = 'xy';\n",
      errors: [
        { messageId: 'nonAsciiSymbolFixed' },
        { messageId: 'nonAsciiSymbolFixed' },
      ],
    },
    // Square brackets autofix; comparison operators stay unmapped.
    {
      code: "const s = '⟦x⟧ ≠ 0';\n",
      output: "const s = '[x] ≠ 0';\n",
      errors: [
        { messageId: 'nonAsciiSymbolFixed' },
        { messageId: 'nonAsciiSymbolFixed' },
        { messageId: 'nonAsciiSymbol' },
      ],
    },
    // Curly quotes are unmapped - a straight quote can terminate the
    // surrounding string literal, so they are manual errors.
    {
      code: "const s = '“hi”';\n",
      output: null,
      errors: [
        { messageId: 'nonAsciiSymbol' },
        { messageId: 'nonAsciiSymbol' },
      ],
    },
    // Unmapped content/legal symbols are manual errors with no fix.
    {
      code: "const s = '© 2026';\n",
      output: null,
      errors: [{ messageId: 'nonAsciiSymbol' }],
    },
    {
      code: "const s = '⭐';\n",
      output: null,
      errors: [{ messageId: 'nonAsciiSymbol' }],
    },
    // Emoji are surrogate pairs - reported once per code point, no fix.
    {
      code: "const s = '👋';\n",
      output: null,
      errors: [{ messageId: 'nonAsciiSymbol' }],
    },
    // `replacements` overrides and extends the table, U+XXXX keys allowed.
    {
      code: "const s = '©';\nconst t = '§ 3';\n",
      options: [{ replacements: { 'U+00A9': '(c)', '§': 'section' } }],
      output: "const s = '(c)';\nconst t = 'section 3';\n",
      errors: [
        { messageId: 'nonAsciiSymbolFixed' },
        { messageId: 'nonAsciiSymbolFixed' },
      ],
    },
    // An override can also shorten a default mapping.
    {
      code: "const s = 'a—b';\n",
      options: [{ replacements: { '—': '-' } }],
      output: "const s = 'a-b';\n",
      errors: [{ messageId: 'nonAsciiSymbolFixed' }],
    },
  ],
});

ruleTesterTs.run('no-non-ascii-symbols (ts)', rule, {
  valid: [
    { code: 'export const label: string = "ok";\n' },
    // Declaration files are exempt (generated/contract surface).
    {
      code: 'declare const a: "x → y";\n',
      filename: 'types.d.ts',
    },
  ],
  invalid: [
    {
      code: 'export const range = "2024 — 2025";\n',
      output: 'export const range = "2024 -- 2025";\n',
      errors: [{ messageId: 'nonAsciiSymbolFixed' }],
    },
  ],
});

function badOptionsConfig(options: unknown): Linter.Config {
  return {
    plugins: { test: { rules: { 'no-non-ascii-symbols': rule } } },
    rules: {
      'test/no-non-ascii-symbols': ['error', options] as Linter.RuleEntry,
    },
  };
}

describe('no-non-ascii-symbols option validation', () => {
  const linter = new Linter();

  it('rejects allow entries that are not a single code point', () => {
    expect(() =>
      linter.verify('const a = 1;\n', badOptionsConfig({ allow: ['ab'] })),
    ).toThrow(/single character or U\+XXXX/);
  });

  it('rejects replacement values that are themselves violations', () => {
    expect(() =>
      linter.verify(
        'const a = 1;\n',
        badOptionsConfig({ replacements: { '→': '→' } }),
      ),
    ).toThrow(/ASCII-safe/);
  });
});
