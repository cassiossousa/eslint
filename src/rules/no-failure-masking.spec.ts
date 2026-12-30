import { RuleTester } from 'eslint';
import { stubParser } from '../stub-parser';
import rule from './no-failure-masking';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

ruleTester.run('no-failure-masking', rule, {
  valid: [
    // --- try/catch that actually handles ---
    'try { f(); } catch (e) { console.error(e); }',
    'try { f(); } catch { throw new Error("wrapped"); }',
    'function g() { try { f(); } catch (e) { report(e); return fallback(); } }',
    'try { f(); } finally { cleanup(); }',
    'function h() { try { f(); } catch (e) { if (e.code === "ENOENT") return; throw e; } }',
    // --- promise handlers with observable effects ---
    'p.catch((e) => console.warn(e));',
    'p.catch(function (e) { logger.error(e); });',
    'p.catch((e) => { console.warn(e); return null; });',
    'p.catch((e) => fallback(e));',
    'p.catch(async (e) => { await report(e); });',
    'p.then(ok, (e) => console.warn(e));',
    'p.catch(externalHandler);',
    'p.catch();',
    // --- non-handler .then single arg ---
    'p.then((v) => v * 2);',
    // --- text fixtures: allowed workflow/shell shapes ---
    {
      code: 'jobs:\n  x:\n    steps:\n      - run: cmd || handle_failure\n',
      filename: '.github/workflows/ci.yml',
      languageOptions: { parser: stubParser },
    },
    {
      code: 'jobs:\n  x:\n    continue-on-error: false\n',
      filename: '.github/workflows/ci.yml',
      languageOptions: { parser: stubParser },
    },
    {
      code: 'if ! git diff; then changed=""; fi\n',
      filename: 'scripts/deploy.sh',
      languageOptions: { parser: stubParser },
    },
    {
      code: '# docs mention || true and continue-on-error: true freely\n',
      filename: 'README.md',
      languageOptions: { parser: stubParser },
    },
    {
      code: '{"scripts":{"build":"vite build"}}',
      filename: 'package.json',
      languageOptions: { parser: stubParser },
    },
    {
      code: '<html><body>catch (e) {} in prose is not matched here</body></html>',
      filename: 'docs/page.txt',
      languageOptions: { parser: stubParser },
    },
  ],
  invalid: [
    // --- empty / comment-only catch clauses ---
    {
      code: 'try { f(); } catch {}',
      errors: [{ messageId: 'emptyCatch' }],
    },
    {
      code: 'try { f(); } catch (e) {}',
      errors: [{ messageId: 'emptyCatch' }],
    },
    {
      code: 'try { f(); } catch (e) { /* intentionally ignored */ }',
      errors: [{ messageId: 'emptyCatch' }],
    },
    {
      code: 'try { f(); } catch {\n  // documented reason\n}',
      errors: [{ messageId: 'emptyCatch' }],
    },
    // --- silent promise handlers ---
    {
      code: 'p.catch(() => {});',
      errors: [{ messageId: 'silentHandler' }],
    },
    {
      code: 'p.catch(() => null);',
      errors: [{ messageId: 'silentHandler' }],
    },
    {
      code: "p.catch(() => 'tab not evaluable');",
      errors: [{ messageId: 'silentHandler' }],
    },
    {
      code: 'p.catch(() => undefined);',
      errors: [{ messageId: 'silentHandler' }],
    },
    {
      code: 'p.catch(() => ({ code: 1 }));',
      errors: [{ messageId: 'silentHandler' }],
    },
    {
      code: 'p.catch((e) => e.message);',
      errors: [{ messageId: 'silentHandler' }],
    },
    {
      code: 'p.catch(function () { return null; });',
      errors: [{ messageId: 'silentHandler' }],
    },
    {
      code: 'p.catch(() => { return; });',
      errors: [{ messageId: 'silentHandler' }],
    },
    {
      code: 'p.then(ok, () => {});',
      errors: [{ messageId: 'silentHandler' }],
    },
    {
      code: 'p.then(ok, () => DEFAULT);',
      errors: [{ messageId: 'silentHandler' }],
    },
    // --- workflow text patterns ---
    {
      code: 'jobs:\n  x:\n    continue-on-error: true\n',
      filename: '.github/workflows/nightly.yml',
      languageOptions: { parser: stubParser },
      errors: [{ messageId: 'continueOnError' }],
    },
    {
      code: '      - run: git fetch || true\n',
      filename: '.github/workflows/ci.yaml',
      languageOptions: { parser: stubParser },
      errors: [{ messageId: 'shellMask' }],
    },
    {
      code: '      - run: cleanup || :\n',
      filename: '.github/workflows/ci.yml',
      languageOptions: { parser: stubParser },
      errors: [{ messageId: 'shellMask' }],
    },
    {
      code: '          if-no-files-found: warn\n',
      filename: '.github/workflows/ci.yml',
      languageOptions: { parser: stubParser },
      errors: [{ messageId: 'ifNoFilesWarn' }],
    },
    // --- shell / hook text patterns ---
    {
      code: '#!/bin/sh\nnpm run risky || true\n',
      filename: 'scripts/deploy.sh',
      languageOptions: { parser: stubParser },
      errors: [{ messageId: 'shellMask' }],
    },
    {
      code: 'npm run verify\nset +e\n',
      filename: '.husky/pre-push',
      languageOptions: { parser: stubParser },
      errors: [{ messageId: 'setPlusE' }],
    },
    {
      code: 'all:\n\tcmd || true\n',
      filename: 'Makefile',
      languageOptions: { parser: stubParser },
      errors: [{ messageId: 'shellMask' }],
    },
    // --- package.json scripts ---
    {
      code: '{"scripts":{"check":"node a.mjs || true"}}',
      filename: 'package.json',
      languageOptions: { parser: stubParser },
      errors: [{ messageId: 'shellMask' }],
    },
    // --- inline html script ---
    {
      code: '<script>try { x(); } catch (e) {}</script>',
      filename: 'apps/web/index.html',
      languageOptions: { parser: stubParser },
      errors: [{ messageId: 'emptyInlineCatch' }],
    },
  ],
});
