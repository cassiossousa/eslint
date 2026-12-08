import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-dynamic-env-var';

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

ruleTester.run('no-dynamic-env-var', rule, {
  valid: [
    // Fixed-name reads are the undeclared rule's job.
    { code: 'const a = process.env.API_URL;\n', filename: 'src/a.ts' },
    { code: 'const b = import.meta.env.VITE_X;\n', filename: 'src/b.ts' },
    { code: 'const c = Bun.env.PORT;\n', filename: 'src/c.ts' },
    { code: 'const d = Deno.env.get("KEY");\n', filename: 'src/d.ts' },
    // Static template literal and string-literal computed keys are names.
    { code: 'const e = process.env["STATIC_KEY"];\n', filename: 'src/e.ts' },
    { code: 'const f = process.env[`ALSO_STATIC`];\n', filename: 'src/f.ts' },
    // Writes are not reads.
    { code: 'process.env[key] = "x";\n', filename: 'src/g.ts' },
    { code: 'delete process.env[dynamic];\n', filename: 'src/h.ts' },
    // Non-env computed access is ignored.
    { code: 'const i = config[key];\n', filename: 'src/i.ts' },
  ],
  invalid: [
    {
      code: 'const v = process.env[name];\n',
      filename: 'src/a.ts',
      errors: [{ messageId: 'dynamic' }],
    },
    {
      code: 'const v = process.env[`PREFIX_${suffix}`];\n',
      filename: 'src/b.ts',
      errors: [{ messageId: 'dynamic' }],
    },
    {
      code: 'const v = import.meta.env[key];\n',
      filename: 'src/c.ts',
      errors: [{ messageId: 'dynamic' }],
    },
    {
      code: 'const v = Bun.env[key];\n',
      filename: 'src/d.ts',
      errors: [{ messageId: 'dynamic' }],
    },
    {
      code: 'const v = Deno.env.get(key);\n',
      filename: 'src/e.ts',
      errors: [{ messageId: 'dynamic' }],
    },
    {
      // Destructuring with a computed key cannot be checked either.
      code: 'const { [key]: v } = process.env;\n',
      filename: 'src/f.ts',
      errors: [{ messageId: 'dynamic' }],
    },
    {
      // Deno.env.get with no args, a spread, or a non-string arg.
      code: 'const a = Deno.env.get();\nconst b = Deno.env.get(...args);\nconst c = Deno.env.get(123);\n',
      filename: 'src/g.ts',
      errors: [
        { messageId: 'dynamic' },
        { messageId: 'dynamic' },
        { messageId: 'dynamic' },
      ],
    },
    {
      // Optional-chained computed access.
      code: 'const v = process.env?.[key];\n',
      filename: 'src/h.ts',
      errors: [{ messageId: 'dynamic' }],
    },
  ],
});

ruleTesterTs.run('no-dynamic-env-var (TypeScript)', rule, {
  valid: [
    {
      code: 'const v = process.env!.STATIC;\n',
      filename: 'src/a.ts',
    },
  ],
  invalid: [
    {
      code: 'const v = process.env![key];\n',
      filename: 'src/b.ts',
      errors: [{ messageId: 'dynamic' }],
    },
    {
      // TypeScript wrappers around the env object still count as reads.
      code: 'const v = (process.env as Record<string, string>)[key];\n',
      filename: 'src/c.ts',
      errors: [{ messageId: 'dynamic' }],
    },
  ],
});
