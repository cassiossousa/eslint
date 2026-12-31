# @cassioss/eslint-plugin

Public ESLint plugin package. Root conventions apply.

## Contract

- `exports` points at built `dist/`, never raw TS. `src/` is source of truth; `tsup` produces `dist/index.js` + `dist/index.d.ts`.

## Shape

- `src/index.ts` - default-exported `ESLint.Plugin`; `meta` (`name`, `version` from `package.json`, `namespace: '@cassioss'`), `rules`, `configs.recommended` (self-contained flat-config blocks; consumers only spread it).
- `src/rules/<kebab-name>.ts` - one file per rule; default-exported `Rule.RuleModule`; rule id `@cassioss/<kebab-name>`.
- `src/rules/<kebab-name>.spec.ts` - Jest `RuleTester` specs for behavior cases; direct `rule.create`/`Linter` specs only for cases RuleTester cannot express.
- `src/condition-dispatch.ts` - shared boolean-dispatch detection for `no-boolean-dispatch` and `max-leaf-conditions`; keep both consistent through it.
- `src/spec-ast.ts` - shared parser-agnostic AST helpers for spec-file rules (`it`/`test` detection, `expect` recognition); new spec rules import from here.
- `src/stub-parser.ts` - empty-`Program` parser for unparseable files; `recommended` attaches it to non-JS files so parser-agnostic rules cover them.

## Rules

- `max-leaf-conditions` - flags maximal `&&`/`||`/`??` chains over `maxOperands` leaves (default 4). Only `operators` members (default all three) flatten into the count; a disabled operator is one opaque leaf. Boolean-dispatch operands contribute their element count. Options: `maxOperands`, `operators`.
- `no-boolean-dispatch` - flags evaluated conditions aggregated via `.some()/.every()/.includes()/.find()/.filter()`, `.includes(true|false)` on any receiver, and `.map().some(Boolean)`. Sets need `minOperands` (default 3) majority condition-shaped elements; truthiness bags over data and predicate-table idioms stay legal. Option: `minOperands`.
- `no-lint-suppressions` - bans suppression comments (`eslint-disable`, `@ts-ignore`, `biome-ignore`, ...) via AST comments. Options `allow` (drop built-ins by name), `extra` (literal substrings).
- `no-number-suffix` - flags `Identifier` names ending in digits (decls, params, imports, member props, object keys). Options `allow`, `allowRegex`, `extensions` (file-extension scope; keep it out of `defaultOptions` - ESLint merges option arrays index-by-index). JSX names and `#private` fields not covered.
- `no-filename-number-suffix` - flags path segments whose dot-parts end in digits (`jobsBatch1.ts`, `v2/`). Parser-agnostic (`Program` only). Options `allow`, `allowRegex`.
- `no-undeclared-env-var` - flags env reads not in `.env.example` (nearest file walking up, or `envFile` option). Covers `process.env`, `import.meta.env`, `Bun.env`, `Deno.env.get()`, destructuring, calls; `NODE_ENV` and Vite `import.meta.env` builtins allowed; `allow` supports trailing `*` prefix match. Shares `src/env-file.ts` (parse + stat-keyed cache) and `src/env-access.ts` (AST read detection) with `no-dynamic-env-var`.
- `no-dynamic-env-var` - errors on computed-key env reads (`process.env[name]`, ``process.env[`P_${x}`]``, `Deno.env.get(key)`). Warn severity in `recommended`.
- `unicode-guard` - ASCII-only identifiers (`Identifier`, `JSXIdentifier`, `PrivateIdentifier`) and comments; strings/templates/regexes/JSX text exempt. Autofix: NFKD fold + table (ß->ss, ł->l, ...) and safe symbols (→->`->`, —->`--`, …->`...`); Cyrillic/Greek/CJK/emoji and unsafe symbols report without fix.

## Dependencies

- `eslint` peer dep: `^9.0.0 || ^10.0.0`.
- Build/test/lint tooling is devDependencies only - not inherited by consumers.

## Gates

- `npm run check` = `lint` + `typecheck` + `test` + `build`; run before pushing.
- Jest coverage floor: package-wide `global` in `jest.config.cjs`.
- Lint: `@eslint/js` + `typescript-eslint` + `eslint-plugin-eslint-plugin` + `eslint-plugin-n` recommended flat configs.
- Commits conventional (`commitlint` on `commit-msg`).

## Governance

- `main`: PR required, squash-merge only, no force-push, no branch deletion, no bypass actors; checks `verify`, `gitleaks`, `zizmor` must be green.
- Releases: tag `v<version>` on `main` after merge; `npm publish --access public` as `cassioss`. Version bumps default to patch; minor/major need explicit approval.

## Adding a rule

1. `src/rules/<kebab-name>.ts` default-exporting a `Rule.RuleModule`.
2. Register in `src/index.ts` `rules` + `configs.recommended`.
3. `src/rules/<kebab-name>.spec.ts` with `RuleTester` valid/invalid cases (direct specs only for cases RuleTester cannot express).
4. Doc page under `docs/rules/` - error/non-error examples, options, what the rule cannot see.
5. Bump `version` in `package.json` for a release; tag `v<version>`.

## Shared standards (dev-standards)

Vendored from `cassiossousa/dev-standards` at `.standards/` - see `standards.config.json`, `docs/adopting.md` there. Never edit vendored files; run `npm run standards:sync` after a submodule bump.

<!-- dev-standards:begin universal-rules -->
## Hard Forbidden Anti-Patterns (Instant Rejection)

- **NO Type/Lint Escape Hatches:** Never write `any`, `@ts-ignore`,
  `@ts-expect-error`, `@ts-nocheck`, `as unknown as T`, `cast()` to silence
  the checker, `getattr` tricks, or add `eslint-disable` /
  `biome-ignore` / `# type: ignore` / `# noqa` / `pylint: disable` comments
  to make a gate pass - fix the underlying code instead. Narrow unknown
  data at runtime boundaries. Existing suppressions are debt: remove them
  by fixing the code, never by silencing the rule.
- **NO Tautological "Test Theater":** Never write snapshot-only tests or
  `expect(fn).toHaveBeenCalled()`-style mocks that pass when the core logic
  is broken. Assert behavior and state.
- **TDD - NO Behavior Changes Without a Failing-First Test:** Every change
  to runtime behavior - bug fixes, new features, behavior-affecting
  refactors - follows red → green → refactor: write the test that captures
  the intended behavior, RUN it and watch it fail against the current code,
  then implement, then watch it pass. Bug fixes specifically need a
  regression test that (1) fails on the broken code and (2) guards the
  fix. Exempt: docs, config, types-only changes, and test-only changes.
  When a behavior is genuinely untestable, prove it with the narrowest
  real check available BEFORE fixing - never ship an unverified fix.
- **NO Re-Declared Business Constants in Tests:** Specs must not copy
  production constants, patterns, routes, or storage keys - import them
  from source so tests fail when the rule drifts.
- **NO Personal/Sensitive Data Versioned:** CPF, RG, CNH (driver's
  license), birth date, phone, email, full home address (CEP, street,
  neighborhood, number), marital status, and demographic/personal answers
  are PII - they live only in databases and runtime responses, NEVER in
  tracked files, fixtures, snapshots, mocks, tests, docs, or commit
  messages. Test fixtures/mocks use synthetic values only. Contact happens
  via public profiles, not a committed email.
- **NO Unapproved Dependencies:** Do not install new packages without
  explicit approval.
- **NO Unapproved Version Bumps:** Version bumps default to patch; only
  bump minor or major when the user explicitly approves.
- **NO Ghost Files or Dead Code:** Do not leave unused exports, dead
  helpers, or commented-out code blocks behind. Delete dead code
  deterministically - prove non-reachability with the repo's dead-code
  gate (e.g. `knip`, `knip --production`), coverage, and search before
  removing; run the `prune-dead-code` skill for dedicated cleanup
  passes.
- **NO Failure Masking:** Never turn a failure into a success signal: no
  empty or constant-returning `catch`/`.catch()` handlers, no `|| true` /
  `|| :` exit-status masks, no `continue-on-error: true`, no
  `if-no-files-found: warn|ignore`, no `set +e`. Handle it explicitly
  (log + rethrow, consume `steps.<id>.outcome`, or an observable
  fallback) or let it fail loudly. Enforced by `@cassioss/no-failure-masking`
  and the `check-failure-masking` gate.
- **NO Force-Push to `main`:** never run `git push --force`,
  `--force-with-lease`, or any history-rewriting push against `main`.
  Fix mistakes with a new commit (or follow the repo's branching/PR
  policy), and restrict force-pushes to your own unshared feature
  branches.
<!-- dev-standards:end universal-rules -->

<!-- dev-standards:begin commit-hygiene -->
## Definition of Done - gate tiers

Default to targeted local checks; CI is the authoritative full gate.

| Tier        | When                                                        |
| ----------- | ----------------------------------------------------------- |
| Pre-commit  | Every commit - fast file-scoped checks on staged files only |
| Commit-msg  | Every commit - conventional-commit format enforced          |
| Pre-push    | Every push - fast repo gates within a small time budget     |
| CI          | Every push/PR - the authoritative merge gate                |
| Manual deep | High-risk changes only - runtime/deep checks CI excludes    |

Before finishing ANY task:

1. Stage the files you changed and run the staged-file gate (e.g.
   `npx lint-staged` or the repo's `verify-pre-commit`); fix failures and
   re-stage.
2. Run the narrowest checks that cover the change (typecheck, focused
   tests, lint).
3. Do NOT run the full local gate for routine small changes - CI runs it
   on every push/PR. Run it manually only for broad refactors,
   dependency/build-system changes, or explicit user request.

**Commit-path check:** targeted checks green do NOT prove the change can
be committed. After editing files, stage them and run the staged-file gate
(or attempt the commit itself) and fix any failure. Never finish a task
leaving `git commit` broken. If a hook failure is environmental, fix the
tooling - do not bypass the hook.
<!-- dev-standards:end commit-hygiene -->

<!-- dev-standards:begin green-ci -->
## Green-CI Guarantee and Workflow Integrity

- **Every change must merge green.** CI is the authoritative gate. For
  routine changes, targeted local checks plus pre-commit/pre-push hooks
  are enough; run the full local gate only for broad or high-risk
  changes.
- **Never weaken CI to make it pass.** Do NOT edit `.github/workflows/`,
  CI scripts, thresholds, baselines, or gate logic to bypass a failure -
  fix the underlying code instead. The only sanctioned pressure valves
  are documented ones (explicit opt-out markers, `--update-baseline`-style
  commands for intentional baseline growth).
- **Workflow changes require explicit request.** Only modify CI workflows
  (`.github/workflows/*.yml`) when the user explicitly asks for it. All
  other gates - scripts, configs, thresholds in repo tooling - may be
  adjusted when a change legitimately requires it, but never to mask a
  regression.
<!-- dev-standards:end green-ci -->
