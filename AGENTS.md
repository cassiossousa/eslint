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
- `src/stub-parser.ts` - empty-`Program` parser for files ESLint cannot
  parse. The `recommended` config attaches it to every non-JS linted file so
  parser-agnostic rules (filename checks) cover the whole tree; content rules
  never match those files and `max-lines` is off for them.

## Rules

- `no-long-conditional-chains` - flags maximal `||` chains over `maxOperands`
  flattened operands (default 5). `&&`/`??` bound the chain; parens are
  flattened by the parser. `maxOperands` is a rule option, so consumers can
  tighten it per `files` scope.
- `no-lint-suppressions` - bans suppression comments (`eslint-disable`,
  `@ts-ignore`, `biome-ignore`, ...) over AST comments, so strings can't
  false-positive. Options `allow` (drop built-in patterns by name) and
  `extra` (add literal substrings) tune the banned set per scope.
- `no-numeric-suffix` - flags any path segment (file or directory) whose
  dot-separated parts end in digits: `jobsBatch1.ts`, `v2/`, `data.2024.json`
  all fail. Options `allow` (repo-relative paths or `dir/` prefixes) and
  `allowPatterns` (regexes exempting parts like `^v\d+$`) tune exemptions per
  scope. Parser-agnostic: runs on `Program` and never touches the AST, which
  is why the stub parser exists.

## Dependencies

`eslint` is a peer dependency (`^9.0.0 || ^10.0.0`). Build/test/lint tooling
is devDependencies only - consumers must not inherit the plugin's toolchain.

## Gates that matter here

- `npm run check` = `lint` + `typecheck` + `test` + `build`; run it before
  pushing.
- Jest coverage floor is package-wide `global` in `jest.config.cjs`.
- Lint uses `@eslint/js` + `typescript-eslint` + `eslint-plugin-eslint-plugin`
  + `eslint-plugin-n` recommended flat configs.
- Commits are conventional (`commitlint` on `commit-msg`).

## Governance

- `main` is protected by a GitHub ruleset: PRs only, no force-pushes, no
  branch deletion. Never push directly to `main` or force-push any branch.
- Releases are tagged `v<version>` on `main` after merge; publish with
  `npm publish --access public` as user `cassioss`.

## Adding a rule

1. `src/rules/<kebab-name>.ts` default-exporting a `Rule.RuleModule`.
2. Register it in `src/index.ts` `rules` and `configs.recommended` scope.
3. `src/rules/<kebab-name>.spec.ts` with `RuleTester` valid/invalid cases
   (plus direct specs only for edge cases RuleTester cannot express).
4. Doc page under `docs/rules/` - error and non-error examples, options, and
   what the rule cannot see.
5. Bump `version` in `package.json` for a release, then tag `v<version>`.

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
- **NO Ghost Files or Dead Code:** Do not leave unused exports, dead
  helpers, or commented-out code blocks behind.
- **NO Force-Push to `main`:** never run `git push --force`,
  `--force-with-lease`, or any history-rewriting push against `main`.
  Fix mistakes with a new commit (or follow the repo's branching/PR
  policy), and restrict force-pushes to your own unshared feature
  branches.
<!-- dev-standards:end universal-rules -->

<!-- dev-standards:begin agent-skills -->
## Agent skills

**Skills live in exactly one place: `.agents/skills/<name>/SKILL.md`.** All
current skills are there; ALL new skills must be created there. No other
directory may store skills - `.devin/` holds only Devin tool config, and no
new skills folders may be created anywhere else. Custom subagent profiles
live in `.agents/agents/<name>.md` (profile id comes from the `name:`
frontmatter). Some skills are vendored from `cassiossousa/dev-standards` -
edit them there, never in the vendored copy (the drift gate will fail).

**Consult skills at planning start.** Before writing ANY plan or starting
ANY task, inventory `.agents/skills/` and load every skill whose
description matches the work - at minimum during planning stages, and again
before implementing.

Skills vendored from dev-standards typically include the GitHub-facing
writing skills (`pr-description-writing`, `pr-thread-replies`,
`pr-review-lens`, `code-comment-style`) and delegation skills
(`epic-chunk`, `review-council`). Repo-specific skills stay local. The
writing skills govern GitHub-facing prose only; they never override repo
gates, and nothing they produce is published without explicit user
approval.
<!-- dev-standards:end agent-skills -->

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
