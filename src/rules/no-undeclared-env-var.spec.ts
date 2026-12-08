import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-undeclared-env-var';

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

// Each test file gets its own temp project root holding a `.env.example`,
// because discovery walks up from the linted file's directory.
const roots: string[] = [];

function makeRoot(envExample?: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'env-rule-'));
  roots.push(root);
  if (envExample !== undefined) {
    fs.writeFileSync(path.join(root, '.env.example'), envExample);
  }
  return root;
}

function srcFile(root: string, name = 'app.ts'): string {
  const dir = path.join(root, 'src');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, name);
}

afterAll(() => {
  for (const root of roots) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

const DECLARED = 'API_URL=\nPORT=3000\n# OPTIONAL_KEY=\nexport EXPORTED=1\n';

ruleTester.run('no-undeclared-env-var', rule, {
  valid: [
    // Declared names pass.
    {
      code: 'const u = process.env.API_URL;\nconst p = process.env.PORT;\n',
      filename: srcFile(makeRoot(DECLARED)),
    },
    // Commented-out assignments and `export` lines declare names too.
    {
      code: 'const o = process.env.OPTIONAL_KEY;\nconst e = process.env.EXPORTED;\n',
      filename: srcFile(makeRoot(DECLARED)),
    },
    // NODE_ENV is always allowed.
    {
      code: 'const env = process.env.NODE_ENV;\n',
      filename: srcFile(makeRoot('')),
    },
    // Vite builtins on import.meta.env need no declaration.
    {
      code: 'const m = import.meta.env.MODE;\nconst d = import.meta.env.DEV;\n',
      filename: srcFile(makeRoot('')),
    },
    // ...but other import.meta.env reads still need declaring.
    {
      code: 'const api = import.meta.env.VITE_API_URL;\n',
      filename: srcFile(makeRoot('VITE_API_URL=\n')),
    },
    // Writes and deletes are not reads.
    {
      code: 'process.env.NEW_VAR = "x";\ndelete process.env.OLD_VAR;\n',
      filename: srcFile(makeRoot('')),
    },
    // Update expressions, for-in targets and destructuring writes are
    // writes too - the env object is being mutated, not read.
    {
      code: 'process.env.COUNTER++;\nfor (process.env.KEY in source) {}\n({ a: process.env.TARGET } = source);\n',
      filename: srcFile(makeRoot('')),
    },
    // String-literal and template computed keys are static names.
    {
      code: 'const a = process.env["API_URL"];\nconst b = process.env[`PORT`];\n',
      filename: srcFile(makeRoot(DECLARED)),
    },
    // Rest elements in destructuring declare nothing.
    {
      code: 'const { ...rest } = process.env;\n',
      filename: srcFile(makeRoot('')),
    },
    // env-looking members on other objects are ignored.
    {
      code: 'const a = ns.meta.env.KEY;\nconst b = Deno.env.notGet("X");\n',
      filename: srcFile(makeRoot('')),
    },
    // Computed keys are the dynamic rule's job.
    {
      code: 'const v = process.env[name];\n',
      filename: srcFile(makeRoot('')),
    },
    // Destructuring a declared name passes; undeclared handled below.
    {
      code: 'const { API_URL } = process.env;\n',
      filename: srcFile(makeRoot(DECLARED)),
    },
    // `allow` exact names and `*` prefixes.
    {
      code: 'const a = process.env.CI_TOKEN;\nconst b = process.env.npm_config_x;\n',
      filename: srcFile(makeRoot('')),
      options: [{ allow: ['CI_TOKEN', 'npm_*'] }],
    },
    // envFile option: names merge across multiple files.
    {
      code: 'const a = process.env.FROM_A;\nconst b = process.env.FROM_B;\n',
      filename: srcFile(makeRoot('')),
      options: [
        {
          envFile: [
            path.join(makeRoot('FROM_A=1\n'), '.env.example'),
            path.join(makeRoot('FROM_B=2\n'), '.env.example'),
          ],
        },
      ],
    },
    // Non-env member reads are ignored.
    {
      code: 'const a = config.API_URL;\nconst b = other.env.PORT;\n',
      filename: srcFile(makeRoot('')),
    },
  ],
  invalid: [
    // Undeclared read on process.env.
    {
      code: 'const u = process.env.MISSING_VAR;\n',
      filename: srcFile(makeRoot(DECLARED)),
      errors: [{ messageId: 'undeclared' }],
    },
    // Undeclared reads across sources: Bun.env and Deno.env.get().
    {
      code: 'const a = Bun.env.MISSING_A;\nconst b = Deno.env.get("MISSING_B");\n',
      filename: srcFile(makeRoot(DECLARED), 'runtime.ts'),
      errors: [{ messageId: 'undeclared' }, { messageId: 'undeclared' }],
    },
    // Destructuring reports the property key.
    {
      code: 'const { MISSING_KEY: renamed } = process.env;\n',
      filename: srcFile(makeRoot(DECLARED)),
      errors: [{ messageId: 'undeclared' }],
    },
    // Assignment destructuring too.
    {
      code: 'let v;\n({ MISSING_KEY: v } = process.env);\n',
      filename: srcFile(makeRoot(DECLARED)),
      errors: [{ messageId: 'undeclared' }],
    },
    // Template-literal static keys count as names.
    {
      code: 'const u = process.env[`MISSING_TPL`];\n',
      filename: srcFile(makeRoot(DECLARED)),
      errors: [{ messageId: 'undeclared' }],
    },
    // import.meta.env non-builtin needs declaring.
    {
      code: 'const v = import.meta.env.VITE_SECRET;\n',
      filename: srcFile(makeRoot('')),
      errors: [{ messageId: 'undeclared' }],
    },
    // No .env.example anywhere above the file -> setup error.
    {
      code: 'const u = process.env.ANYTHING;\n',
      filename: srcFile(makeRoot()),
      errors: [{ messageId: 'noEnvFile' }],
    },
    // envFile option pointing at a missing file -> setup error.
    {
      code: 'const u = process.env.ANYTHING;\n',
      filename: srcFile(makeRoot(DECLARED)),
      options: [{ envFile: path.join(makeRoot(), 'nope.env') }],
      errors: [{ messageId: 'unreadableEnvFile' }],
    },
    // Declared in one file but read undeclared still fails per read.
    {
      code: 'const a = process.env.API_URL;\nconst b = process.env.SECRET;\n',
      filename: srcFile(makeRoot(DECLARED)),
      errors: [{ messageId: 'undeclared' }],
    },
    // Destructuring with a default value still reads the env name.
    {
      code: 'function load({ FALLBACK_KEY = "x" } = process.env) {}\n',
      filename: srcFile(makeRoot(DECLARED)),
      errors: [{ messageId: 'undeclared' }],
    },
  ],
});

ruleTesterTs.run('no-undeclared-env-var (TypeScript)', rule, {
  valid: [
    // Non-null/assertion wrappers around the env object still read.
    {
      code: 'const u = process.env!.API_URL;\nconst v = (process.env as any).PORT;\n',
      filename: srcFile(makeRoot(DECLARED)),
    },
    // Optional chaining on the read itself.
    {
      code: 'const u = process.env?.API_URL;\n',
      filename: srcFile(makeRoot(DECLARED)),
    },
    // Computed key: name is null, this rule skips it (dynamic rule's job).
    {
      code: 'function load(key: string) {\n  return process.env[key];\n}\n',
      filename: srcFile(makeRoot(DECLARED)),
    },
  ],
  invalid: [
    {
      code: 'const u = process.env!.MISSING_TS;\n',
      filename: srcFile(makeRoot(DECLARED)),
      errors: [{ messageId: 'undeclared' }],
    },
  ],
});
