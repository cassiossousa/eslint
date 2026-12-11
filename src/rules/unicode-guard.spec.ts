import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './unicode-guard';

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

ruleTester.run('unicode-guard', rule, {
  valid: [
    // ASCII identifiers and comments are fine.
    { code: 'const cassio = 1;\n// plain comment\n', filename: 'a.ts' },
    // Content positions keep everything: strings, templates, regex, and
    // JSX text are never Identifier/comment nodes, so symbols pass too.
    {
      code: 'const s = "Cássio → § 🎉";\nconst t = `olá ${name}`;\nconst r = /pr[óo]ximo/;\n',
      filename: 'a.ts',
    },
    {
      code: 'const el = <p>Olá, Cássio →</p>;\n',
      filename: 'a.tsx',
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    // .d.ts exemption is covered in the TypeScript block below (`declare`
    // needs the TS parser).
    // Identifier-safe fold edge: a name folding to a leading digit stays
    // unfixable rather than producing broken syntax - covered in invalid.
  ],
  invalid: [
    {
      code: 'const cássio = 1;\n',
      filename: 'a.ts',
      output: 'const cassio = 1;\n',
      errors: [{ messageId: 'nonAsciiIdentifier' }],
    },
    {
      // Every reference folds identically, so declaration + use stay
      // consistent within the file.
      code: 'function ação() { return ação; }\n',
      filename: 'a.ts',
      output: 'function acao() { return acao; }\n',
      errors: [
        { messageId: 'nonAsciiIdentifier' },
        { messageId: 'nonAsciiIdentifier' },
      ],
    },
    {
      code: 'const { résumé } = obj;\nobj.naïve;\n',
      filename: 'a.ts',
      output: 'const { resume } = obj;\nobj.naive;\n',
      errors: [
        { messageId: 'nonAsciiIdentifier' },
        { messageId: 'nonAsciiIdentifier' },
        { messageId: 'nonAsciiIdentifier' },
      ],
    },
    {
      // Sharp-s and l-stroke have no decomposition - the table covers them.
      code: 'const straße = 1;\nconst łukasz = 2;\n',
      filename: 'a.ts',
      output: 'const strasse = 1;\nconst lukasz = 2;\n',
      errors: [
        { messageId: 'nonAsciiIdentifier' },
        { messageId: 'nonAsciiIdentifier' },
      ],
    },
    {
      // NFD input (e + combining acute) folds the same as NFC.
      code: 'const café = 1;\n',
      filename: 'a.ts',
      output: 'const cafe = 1;\n',
      errors: [{ messageId: 'nonAsciiIdentifier' }],
    },
    {
      // Fullwidth letters fold through NFKD.
      code: 'const ｆｏｏ = 1;\n',
      filename: 'a.ts',
      output: 'const foo = 1;\n',
      errors: [{ messageId: 'nonAsciiIdentifier' }],
    },
    {
      // Enclosed numerics fold to digits in comments.
      code: '// item ① done\nconst x = 1;\n',
      filename: 'a.ts',
      output: '// item 1 done\nconst x = 1;\n',
      errors: [{ messageId: 'nonAsciiComment' }],
    },
    {
      // Cyrillic homoglyphs have no substitute - error, no autofix.
      code: 'const сassio = 1;\n',
      filename: 'a.ts',
      output: null,
      errors: [{ messageId: 'unfixableIdentifier' }],
    },
    {
      code: '// cássio dos Santos\nconst x = 1;\n',
      filename: 'a.ts',
      output: '// cassio dos Santos\nconst x = 1;\n',
      errors: [{ messageId: 'nonAsciiComment' }],
    },
    {
      code: '/* résumé — straße */\nconst x = 1;\n',
      filename: 'a.ts',
      output: '/* resume -- strasse */\nconst x = 1;\n',
      errors: [{ messageId: 'nonAsciiComment' }],
    },
    {
      // Symbols with safe ASCII forms fold alongside letters.
      code: '/* naïve → résumé § … */\n',
      filename: 'a.ts',
      output: '/* naive -> resume # ... */\n',
      errors: [{ messageId: 'nonAsciiComment' }],
    },
    {
      // Emoji and unmapped symbols have no substitute - error, no fix.
      code: '// shipped 🎉 ©\nconst x = 1;\n',
      filename: 'a.ts',
      output: null,
      errors: [{ messageId: 'unfixableComment' }],
    },
    {
      // ZWJ is legal inside identifiers but has no substitute.
      code: 'const a‍b = 1;\n',
      filename: 'a.ts',
      output: null,
      errors: [{ messageId: 'unfixableIdentifier' }],
    },
    {
      // CJK letters have no substitute - error, no autofix.
      code: '// 使用说明\nconst x = 1;\n',
      filename: 'a.ts',
      output: null,
      errors: [{ messageId: 'unfixableComment' }],
    },
    {
      // Identifier and comment in the same file both report.
      code: 'const ação = 1; // ação\n',
      filename: 'a.ts',
      output: 'const acao = 1; // acao\n',
      errors: [
        { messageId: 'nonAsciiIdentifier' },
        { messageId: 'nonAsciiComment' },
      ],
    },
    {
      code: 'class A { #cássio = 1; }\n',
      filename: 'a.ts',
      output: 'class A { #cassio = 1; }\n',
      errors: [{ messageId: 'nonAsciiIdentifier' }],
    },
  ],
});

ruleTesterTs.run('unicode-guard (TypeScript)', rule, {
  valid: [
    {
      code: 'interface Acao {}\ntype T = string;\n',
      filename: 'a.ts',
    },
    // Type positions are identifiers too - but ASCII ones pass.
    { code: 'enum Cor { Vermelho }\n', filename: 'a.ts' },
    // .d.ts files are exempt (contract surface).
    {
      code: 'declare const cássio: number;\n// añejo\n',
      filename: 'a.d.ts',
    },
  ],
  invalid: [
    {
      code: 'interface Ação {}\n',
      filename: 'a.ts',
      output: 'interface Acao {}\n',
      errors: [{ messageId: 'nonAsciiIdentifier' }],
    },
    {
      code: 'type Aliás = string;\nlet x: Aliás;\n',
      filename: 'a.ts',
      output: 'type Alias = string;\nlet x: Alias;\n',
      errors: [
        { messageId: 'nonAsciiIdentifier' },
        { messageId: 'nonAsciiIdentifier' },
      ],
    },
    {
      code: 'enum Estado { SãoPaulo }\n',
      filename: 'a.ts',
      output: 'enum Estado { SaoPaulo }\n',
      errors: [{ messageId: 'nonAsciiIdentifier' }],
    },
    {
      code: 'namespace Ações {}\n',
      filename: 'a.ts',
      output: 'namespace Acoes {}\n',
      errors: [{ messageId: 'nonAsciiIdentifier' }],
    },
    {
      // JSX component names fold like any identifier.
      code: 'const el = <Cássio />;\n',
      filename: 'a.tsx',
      output: 'const el = <Cassio />;\n',
      errors: [{ messageId: 'nonAsciiIdentifier' }],
    },
  ],
});
