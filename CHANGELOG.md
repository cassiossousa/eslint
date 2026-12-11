# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- `no-presence-only-tests` closes tautology loopholes: await/TS-cast/
  chain wrappers around `expect()` args are unwrapped, the text-query
  family covers `*ByLabelText`/`*ByAltText`/`*ByTitle` and `*ByRole`'s
  `name` option, template literals count as literals, and Vitest
  `expect.soft()` chains are inspected. Tautology pairing is now
  property-matched - accName queries only tautologize
  `toHaveAccessibleName`, so `getByRole('x', { name: 'L' })` +
  `toHaveTextContent('L')` stays legal.
- `no-internal-module-mocks` unwraps `satisfies`, non-null `!`, and
  `await` expressions and resolves dynamic-import aliases
  (`const m = await import('./mod')`).
- `no-direct-fetch-stub` unwraps `satisfies`, non-null `!`, and `await`
  wrappers on fetch globals.
- `configs.recommended` gains an `e2e-spec-exemption` block turning the
  three spec-file rules `off` for `**/e2e/**` and `**/*.e2e.*` -
  Playwright specs are not Jest/RTL theater.

## [0.0.5] - 2026-12-10

### Added

- `@cassioss/unicode-guard` - requires pure ASCII in identifiers and
  comments while all characters stay free in string literals, templates,
  regexes, and JSX text. Autofix folds Latin letters via NFKD plus a
  special table (`ß` -> `ss`, `ł` -> `l`) and maps safe symbols
  (`→` -> `->`, `§` -> `#`, `—` -> `--`); Cyrillic/Greek/CJK/emoji and
  unsafe symbols report without a fix.
- knip dead-code gate, CodeQL configuration, and `prune-dead-code` skill
  (repository tooling).
- This changelog.

### Changed

- dev-standards bump: drops devin guard hooks wiring.

### Documentation

- Project metadata added to README.

## [0.0.4] - 2026-12-08

### Added

- `@cassioss/no-number-suffix` - flags numeric suffixes in identifier
  names (`foo1`, `PAGE_1`, `sha256`).
- `@cassioss/no-filename-number-suffix` - flags numeric suffixes in
  file/directory path segments; parser-agnostic via the stub parser.
- `@cassioss/no-undeclared-env-var` - requires env var reads to be
  declared in `.env.example`.
- `@cassioss/no-dynamic-env-var` - warns on env reads through computed
  keys (warn severity in `recommended`).
- Coverage gate (`jest --coverage`).

### Changed

- Renamed `no-numeric-suffix` to `no-number-suffix`.

### Documentation

- `main` requires PR + green CI checks, squash-only merges.

## [0.0.3] - 2026-12-08

### Added

- `@cassioss/no-boolean-dispatch` - flags conditions packed into arrays
  and aggregated via `.some()`/`.every()`/`.includes()` and friends.
- Boolean-dispatch operands now count their element arity toward
  `max-leaf-conditions`.

## [0.0.2] - 2026-12-08

### Added

- dev-standards gates, hooks, and agent rules vendored via `.standards`
  submodule with profile sync.

### Changed

- Replaced `no-long-conditional-chains` with `max-leaf-conditions`,
  which counts leaf conditions across `&&`, `||`, and `??` with
  configurable operators.

### Documentation

- README formatting cleanup and expanded rule descriptions with
  rationale.
- Governance notes: squash-merge-only on `main`; corrected to allow
  direct pushes (superseded by the PR-required rule in 0.0.4).

## [0.0.1] - 2026-12-07

### Added

- Initial release: `@cassioss/eslint-plugin` package scaffold with
  `no-long-conditional-chains`, `no-lint-suppressions`, and
  `no-numeric-suffix` rules plus a self-contained flat-config
  `recommended`.
