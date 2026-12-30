# @cassioss/eslint-plugin

Public ESLint plugin package. Root `AGENTS.md` conventions apply; this file
covers only what is specific to the package.

## Contract: published package, built output

`@cassioss/eslint-plugin` is a public npm package. Consumers install the
built `dist/` bundle - never point `exports` at raw TypeScript. `src/` is the
source of truth; `tsup` produces `dist/index.js` + `dist/index.d.ts`.

## Shape

- `src/index.ts` - default-exported `ESLint.Plugin` with `meta`
  (`name`, `version` from `package.json`, `namespace: '@cassioss'`), `rules`,
  and `configs.recommended`. `recommended` is a self-contained array of flat
  config objects that registers the plugin inside scoped blocks, so consumers
  only spread it - no global `plugins` entry needed.
- `src/rules/<kebab-name>.ts` - one file per rule, default-exported
  `Rule.RuleModule`. Rule ids are `@cassioss/<kebab-name>`.
- `src/rules/<kebab-name>.spec.ts` - Jest specs using `RuleTester` for
  behavior cases; keep direct `rule.create`/`Linter` specs only for edge
  cases RuleTester cannot express (context fallbacks, schema throws).
- `src/condition-dispatch.ts` - shared boolean-dispatch detection used by
  both `no-boolean-dispatch` (bans the shape) and `max-leaf-conditions`
  (counts dispatch arity as leaves); keep the two rules consistent through
  it rather than duplicating detection.
- `src/spec-ast.ts` - shared syntactic AST helpers for the spec-file
  rules (`it`/`test` block detection, `expect` call recognition);
  parser-agnostic, no type information. New spec rules import from here
  instead of re-implementing the walkers.
- `src/stub-parser.ts` - empty-`Program` parser for files ESLint cannot
  parse. The `recommended` config attaches it to every non-JS linted file so
  parser-agnostic rules (filename checks) cover the whole tree; content rules
  never match those files and `max-lines` is off for them.

## Rules

- `max-leaf-conditions` - flags maximal logical chains (`&&`, `||`, `??`)
  with more than `maxOperands` leaf conditions (default 4). Only operators
  listed in `operators` (default all three) flatten into the count; a
  disabled operator is one opaque leaf. Boolean-dispatch operands
  (`.some()`/`.every()`/`.includes(true|false)` on array literals)
  contribute their element count so bags cannot shrink the total. Both are
  rule options, so consumers can tighten them per `files` scope.
- `no-boolean-dispatch` - flags evaluated conditions packed into arrays
  and aggregated via `.some()/.every()/.includes()/.find()/.filter()`,
  `.includes(true|false)` on any receiver, and `.map().some(Boolean)`-style
  deferred evaluation. Condition sets need `minOperands` (default 3)
  majority condition-shaped elements; truthiness bags over data
  (`[level, search].some(Boolean)`) and the predicate-table idiom
  (`RULES.some((rule) => rule(input))`) stay legal.
- `no-lint-suppressions` - bans suppression comments (`eslint-disable`,
  `@ts-ignore`, `biome-ignore`, ...) over AST comments, so strings can't
  false-positive. Options `allow` (drop built-in patterns by name) and
  `extra` (add literal substrings) tune the banned set per scope.
- `no-number-suffix` - flags any `Identifier` node whose name ends in
  digits (`foo1`, `PAGE_1`, `sha256`): declarations, params, imports,
  member properties, and object keys all count. Options `allow` (exact
  names), `allowRegex` (regexes matched against the full name), and
  `extensions` (file-extension scope, replaces the JS/TS default set
  wholesale - keep it out of `defaultOptions` because ESLint merges option
  arrays index-by-index). JSX names and `#private` fields are different
  node types and are not covered.
- `no-filename-number-suffix` - flags any path segment (file or
  directory) whose dot-separated parts end in digits: `jobsBatch1.ts`,
  `v2/`, `data.2024.json` all fail. Options `allow` (repo-relative paths
  or `dir/` prefixes) and `allowRegex` (regexes exempting parts like
  `^v\d+$`) tune exemptions per scope. Parser-agnostic: runs on `Program`
  and never touches the AST, which is why the stub parser exists.
- `no-undeclared-env-var` - flags reads of env vars not declared in
  `.env.example` (nearest file walking up from the linted file, or the
  `envFile` option). Covers `process.env`, `import.meta.env`, `Bun.env`,
  `Deno.env.get()` member access, destructuring, and calls; `NODE_ENV`
  and Vite's `import.meta.env` builtins are always allowed. `allow`
  entries support a trailing `*` prefix match for platform-injected vars.
  Shares `src/env-file.ts` (parse + stat-keyed cache) and
  `src/env-access.ts` (AST read detection) with `no-dynamic-env-var`.
- `no-dynamic-env-var` - errors on env reads through computed keys
  (`process.env[name]`, ``process.env[`P_${x}`]``, `Deno.env.get(key)`),
  which no tool can check against `.env.example`. Warn severity in
  `recommended`: a deliberate dynamic lookup is a legitimate escape
  hatch, but it should stay visible.
- `unicode-guard` - requires pure ASCII in identifiers (`Identifier`,
  `JSXIdentifier`, `PrivateIdentifier`) and comments; string literals,
  template text, regexes, and JSX text are content positions and keep
  every character (`'Cássio → §'` passes). Autofix folds Latin letters
  via NFKD plus a special table (ß->ss, ł->l, ...) and maps safe symbols
  (→->`->`, —->`--`, …->`...`); Cyrillic/Greek/CJK/emoji and unsafe
  symbols (quotes, other arrows, ⟨⟩) have no substitute and report
  without a fix.

## Dependencies

`eslint` is a peer dependency (`^9.0.0 || ^10.0.0`). Build/test/lint tooling
is devDependencies only - consumers must not inherit the plugin's toolchain.

## Gates that matter here

- `npm run check` = `lint` + `typecheck` + `test` + `build`; run it before
  pushing.
- Jest coverage floor is package-wide `global` in `jest.config.cjs`.
- Lint uses `@eslint/js` + `typescript-eslint` + `eslint-plugin-eslint-plugin`
  - `eslint-plugin-n` recommended flat configs.
- Commits are conventional (`commitlint` on `commit-msg`).

## Governance

- `main` is protected by a `main-protection` ruleset: pull requests
  required, no force-pushes, no branch deletion, no bypass actors.
  Squash-and-merge only, and only after the required checks (`verify`,
  `gitleaks`, `zizmor`) are green - direct pushes to `main` are rejected.
- Releases are tagged `v<version>` on `main` after merge; publish with
  `npm publish --access public` as user `cassioss`. Version bumps default
  to patch (this release is `v0.0.2`); minor/major only on explicit user
  approval.

## Adding a rule

1. `src/rules/<kebab-name>.ts` default-exporting a `Rule.RuleModule`.
2. Register it in `src/index.ts` `rules` and `configs.recommended` scope.
3. `src/rules/<kebab-name>.spec.ts` with `RuleTester` valid/invalid cases
   (plus direct specs only for edge cases RuleTester cannot express).
4. Doc page under `docs/rules/` - error and non-error examples, options, and
   what the rule cannot see.
5. Bump `version` in `package.json` for a release, then tag `v<version>`.

## Shared standards (dev-standards)

Gates, hooks, and agent rules are vendored from the `cassiossousa/dev-standards`
submodule at `.standards/` — see `standards.config.json` and
`docs/adopting.md` in that repo. Never edit vendored files; run
`npm run standards:sync` after a submodule bump.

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
