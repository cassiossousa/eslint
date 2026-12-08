import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-number-suffix';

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

ruleTester.run('no-number-suffix', rule, {
  valid: [
    { code: 'const foo = 1;\n', filename: 'src/foo.ts' },
    { code: 'const i18n = 1;\n', filename: 'src/i18n.ts' },
    { code: 'const utf8String = 1;\n', filename: 'src/enc.ts' },
    { code: 'const camelCase = 1;\n', filename: 'src/camel.ts' },
    { code: 'const UPPER_SNAKE = 1;\n', filename: 'src/upper.ts' },
    // Mid-name digits are fine - only a trailing run counts.
    { code: 'const sha256Hash = 1;\n', filename: 'src/hash.ts' },
    { code: 'const v2Helpers = 1;\n', filename: 'src/helpers.ts' },
    // Strings and comments are not identifiers.
    {
      code: 'const s = "foo1"; // bar2\nconst t = `baz3`;\n',
      filename: 'src/strings.ts',
    },
    // JSX element names are JSXIdentifier, not Identifier - not covered.
    {
      code: 'const el = <Foo1 />;\n',
      filename: 'src/view.tsx',
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    },
    // Extensions outside the default set are skipped.
    { code: 'const foo1 = 1;\n', filename: 'src/foo.md' },
    { code: 'const foo1 = 1;\n', filename: 'src/foo.vue' },
    // Computed string-literal member access is a Literal, not Identifier.
    { code: "obj['prop7'];\n", filename: 'src/member-str.ts' },
    // Options.
    {
      code: 'const foo1 = 1;\nconst s3 = 2;\n',
      filename: 'src/allowed.ts',
      options: [{ allow: ['foo1', 's3'] }],
    },
    {
      code: 'const v1 = 1;\nconst v20 = 2;\nconst sha256 = 3;\n',
      filename: 'src/versioned.ts',
      options: [{ allowRegex: ['^v\\d+$', '^sha\\d+$'] }],
    },
    {
      code: 'const foo1 = 1;\n',
      filename: 'src/only-js.ts',
      options: [{ extensions: ['.js'] }],
    },
  ],
  invalid: [
    {
      code: 'const foo1 = 1;\n',
      filename: 'src/foo.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'let bar22;\n',
      filename: 'src/bar.js',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'var baz_3 = 1;\n',
      filename: 'src/baz.mjs',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'const PAGE_1 = `x`;\nconst PAGE_2 = `y`;\n',
      filename: 'src/pages.ts',
      errors: [{ messageId: 'numberSuffix' }, { messageId: 'numberSuffix' }],
    },
    {
      code: 'function qux4() {}\n',
      filename: 'src/qux.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'function f(param8) {}\n',
      filename: 'src/param.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'const obj = { key5: 1 };\n',
      filename: 'src/obj.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'obj.prop6;\n',
      filename: 'src/member.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      // Declaration and reference are separate Identifier nodes - both flag.
      code: 'import foo8 from "./mod";\nfoo8();\n',
      filename: 'src/importer.ts',
      errors: [{ messageId: 'numberSuffix' }, { messageId: 'numberSuffix' }],
    },
    {
      // Shorthand destructuring has separate key and value Identifiers.
      code: 'const { destruct9 } = {};\n',
      filename: 'src/destructure.ts',
      errors: [{ messageId: 'numberSuffix' }, { messageId: 'numberSuffix' }],
    },
    {
      code: 'const utf82 = 1;\n',
      filename: 'src/enc.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'const foo1 = 1;\n',
      filename: 'src/denied.ts',
      options: [{ allow: ['bar1'], allowRegex: ['^v\\d+$'] }],
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'const foo1 = 1;\n',
      filename: 'src/cjs.cjs',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      // extensions without a leading dot normalize the same way.
      code: 'const foo1 = 1;\n',
      filename: 'src/only-js.js',
      options: [{ extensions: ['js'] }],
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      // extensions replaces the default set wholesale, it does not merge.
      code: 'const foo1 = 1;\n',
      filename: 'src/only-js.js',
      options: [{ extensions: ['.js'] }],
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'const foo1 = 1;\n',
      filename: 'src/tsx.tsx',
      errors: [{ messageId: 'numberSuffix' }],
    },
  ],
});

ruleTesterTs.run('no-number-suffix (TypeScript)', rule, {
  valid: [
    {
      code: 'interface Foo {}\ntype Bar = number;\n',
      filename: 'src/types.ts',
    },
    { code: 'const enum Baz { A }\n', filename: 'src/enum.ts' },
  ],
  invalid: [
    {
      code: 'interface Foo10 {}\n',
      filename: 'src/iface.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'type Bar2 = number;\n',
      filename: 'src/alias.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'enum Baz3 { A }\n',
      filename: 'src/enum.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'class Klass5 {}\n',
      filename: 'src/klass.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'namespace Ns6 {}\n',
      filename: 'src/ns.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
    {
      code: 'let x: Type7;\n',
      filename: 'src/typeref.ts',
      errors: [{ messageId: 'numberSuffix' }],
    },
  ],
});
