import path from 'node:path';
import { type Rule, RuleTester } from 'eslint';
import rule from './no-filename-number-suffix';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

const CODE = 'export const x = 1;\n';

ruleTester.run('no-filename-number-suffix', rule, {
  valid: [
    { code: CODE, filename: 'apps/job-tracker/src/jobsBatch.ts' },
    { code: CODE, filename: 'apps/job-tracker/src/i18n/index.ts' },
    { code: CODE, filename: 'apps/job-tracker/src/vite.config.ts' },
    { code: CODE, filename: 'packages/ui/src/components/Button.tsx' },
    { code: CODE, filename: 'scripts/check-tree.mjs' },
    {
      code: CODE,
      filename: '.devin/hooks.v1.json',
      options: [{ allow: ['.devin/hooks.v1.json'] }],
    },
    {
      code: CODE,
      filename: '.agents/hills/baseline-2026-12-02.md',
      options: [{ allow: ['.agents/hills/'] }],
    },
    {
      code: CODE,
      filename: '.agents/hills/loops/2026-12-02-loop-1.md',
      options: [{ allow: ['.agents/hills/'] }],
    },
    {
      code: CODE,
      filename: 'apps/x/hooks.v1.json',
      options: [{ allowRegex: ['^v\\d+$', '^\\d{4}$'] }],
    },
    {
      code: CODE,
      filename: 'apps/x/data.2024.json',
      options: [{ allowRegex: ['^v\\d+$', '^\\d{4}$'] }],
    },
    {
      code: CODE,
      filename: 'apps/x/v2/helpers.ts',
      options: [{ allowRegex: ['^v\\d+$', '^\\d{4}$'] }],
    },
    {
      code: CODE,
      filename: path.join(path.parse(process.cwd()).root, 'tmp9', 'foo1.ts'),
    },
  ],
  invalid: [
    {
      code: CODE,
      filename: 'apps/job-tracker/src/jobsBatch1.ts',
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: 'apps/job-tracker/src/foo1.spec.ts',
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: 'apps/x/data.2024.json',
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: 'apps/x/v2/helpers.ts',
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: 'scripts/v3/run.mjs',
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: 'docs/guide2.md',
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: '.devin/hooks.v1.json',
      options: [{ allow: ['.devin/other.json'] }],
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: '.agents/skills/foo1.md',
      options: [{ allow: ['.agents/hills/'] }],
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: 'apps/x/dir3/helpers.ts',
      options: [{ allowRegex: ['^v\\d+$', '^\\d{4}$'] }],
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: 'apps/x/jobsBatch1.ts',
      options: [{ allowRegex: ['^v\\d+$', '^\\d{4}$'] }],
      errors: [{ messageId: 'numericSuffix' }],
    },
    {
      code: CODE,
      filename: 'apps/x/v2/jobsBatch1.ts',
      errors: [{ messageId: 'numericSuffix' }],
    },
  ],
});

// Linter.verify always populates physicalFilename/cwd and flat-config
// matching keeps out-of-cwd paths from reaching the rule, so the
// defensive fallbacks in repoRelativePath are exercised through a stub
// context instead.
function runWithContext(context: {
  filename?: string;
  physicalFilename?: string | undefined;
  cwd?: string | undefined;
}) {
  const report = jest.fn();
  const listener = rule.create({
    options: [],
    filename: context.filename ?? 'apps/x/file.ts',
    physicalFilename: context.physicalFilename,
    cwd: context.cwd,
    report,
  } as unknown as Rule.RuleContext);
  listener.Program?.({} as never);
  return report.mock.calls.map(([arg]) => arg);
}

describe('no-filename-number-suffix context fallbacks', () => {
  it('falls back to filename and process.cwd when physicalFilename/cwd are absent', () => {
    const calls = runWithContext({
      filename: 'apps/x/jobsBatch1.ts',
      physicalFilename: undefined,
      cwd: undefined,
    });
    expect(calls).toHaveLength(1);
  });

  it('returns null for paths outside the lint cwd', () => {
    const root = path.parse(process.cwd()).root;
    const calls = runWithContext({
      cwd: path.join(root, 'lint-cwd', 'nested'),
      filename: path.join(root, 'lint-cwd', 'foo1.ts'),
      physicalFilename: path.join(root, 'lint-cwd', 'foo1.ts'),
    });
    expect(calls).toHaveLength(0);
  });
});
