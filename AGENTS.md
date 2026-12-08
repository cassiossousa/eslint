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
