# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.0.5] - 2026-12-10

### Added

- `@cassioss/no-non-ascii-symbols` - forbids non-ASCII punctuation and
  symbols in source (typographic dashes, curly quotes, emoji) while
  allowing accented letters; autofixes common characters via a built-in
  replacement table restricted to substitutions that cannot be mistaken
  for syntax. Options: `allow`, `replacements`.
- `@cassioss/unicode-guard` - requires ASCII in identifiers and comments
  while letters stay free in string literals, templates, regexes, and JSX
  text. Autofix folds Latin letters via NFKD plus a special table
  (`ß` -> `ss`, `ł` -> `l`); Cyrillic/Greek/CJK report without a fix.

### Changed

- Repository gates: knip dead-code gate, CodeQL configuration, and
  dev-standards bump (drops devin guard hooks).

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
- Coverage gate.

### Changed

- Renamed `no-numeric-suffix` to `no-number-suffix`.

## [0.0.3] - 2026-12-08

### Added

- `@cassioss/no-boolean-dispatch` - flags conditions packed into arrays
  and aggregated via `.some()`/`.every()`/`.includes()` and friends.
- Boolean-dispatch operands now count their element arity toward
  `max-leaf-conditions`.

## [0.0.2] - 2026-12-08

### Added

- dev-standards gates, hooks, and agent rules vendored via `.standards`
  submodule.

### Changed

- Replaced `no-long-conditional-chains` with `max-leaf-conditions`,
  which counts leaf conditions across `&&`, `||`, and `??` with
  configurable operators.

## [0.0.1] - 2026-12-07

### Added

- Initial release: `no-long-conditional-chains`, `no-lint-suppressions`,
  and `no-numeric-suffix` rules with a self-contained flat-config
  `recommended`.
