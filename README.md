---
title: '@cassioss/eslint-plugin'
repo: https://github.com/cassiossousa/eslint
featured: true
category: tooling
technologies:
  - ESLint
  - npm
  - TypeScript
  - Jest
summary:
  - Opinionated ESLint rules for flat config, distilled from gates used to guide agentic coding.
  - Ships a self-contained recommended config covering complexity, dispatch, suppression, naming, and env-var hygiene.
  - Each rule is documented with examples and covered by Jest RuleTester specs.
highlights:
  - Drop-in recommended flat config for ESLint 9
  - 12 published npm rules for complexity, naming, env hygiene, and module-literal size
  - RuleTester specs and docs shipped per rule
---

[English](README.md) | [Português (pt-BR)](README.pt-BR.md)

# @cassioss/eslint-plugin

Opinionated ESLint rules for flat config, based on gates and protections used in other repositories to guide agentic coding.

## Install

Requires ESLint `^9.0.0 || ^10.0.0` as a peer dependency.

```bash
npm install -D @cassioss/eslint-plugin
```

## Usage

```js
// eslint.config.js
import cassiossPlugin from '@cassioss/eslint-plugin';

export default [...cassiossPlugin.configs.recommended];
```

`configs.recommended` is a self-contained array of flat config objects. It
registers the plugin inside scoped blocks, so no global `plugins` entry is
required. It enables:

- `@cassioss/max-leaf-conditions` - error
- `@cassioss/no-boolean-dispatch` - error
- `@cassioss/no-lint-suppressions` - error
- `@cassioss/no-large-module-literals` - error
- `@cassioss/no-number-suffix` - error
- `@cassioss/no-undeclared-env-var` - error
- `@cassioss/no-dynamic-env-var` - error
- `@cassioss/unicode-guard` - error
- `@cassioss/no-filename-number-suffix` - error on every linted file
- `@cassioss/no-internal-module-mocks` - error on `**/*.spec.*` / `**/*.test.*`
- `@cassioss/no-direct-fetch-stub` - error on `**/*.spec.*` / `**/*.test.*`
- `@cassioss/no-unasserted-actions` - error on `**/*.spec.*` / `**/*.test.*`

Individual rules can also be enabled in your own config blocks; see
[docs/rules](docs/rules).

## Rules

| Rule                                                                             | What it does                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@cassioss/max-leaf-conditions`](docs/rules/max-leaf-conditions.md)             | Flags maximal logical chains (`&&`, `\|\|`, `??`) with more than `maxOperands` leaf conditions (default 4), e.g. `a && b && c && d && e`. Boolean-dispatch array operands (`.some()`/`.every()`/`.includes(true\|false)` on literals) count their element arity, so packing conditions into a bag does not shrink the count.          |
| [`@cassioss/no-boolean-dispatch`](docs/rules/no-boolean-dispatch.md)             | Flags evaluated conditions packed into arrays and aggregated via `.some()`/`.every()`/`.includes()`/`.find()`/`.filter()`, `.includes(true\|false)` on any receiver, and `.map().some(Boolean)`-style deferred evaluation - the shapes agents use to hide branches from complexity gates.                                             |
| [`@cassioss/no-lint-suppressions`](docs/rules/no-lint-suppressions.md)           | Bans `eslint-disable`, `@ts-ignore`, `biome-ignore`, `prettier-ignore`, `oxlint-disable`, `@ts-expect-error`, `@ts-nocheck` comments, typical of agents trying to bypass existing project rulings                                                                                                                                     |
| [`@cassioss/no-large-module-literals`](docs/rules/no-large-module-literals.md)   | Flags module-level array/object literals over `maxElements` (default 15) - giant inline data belongs in a data file or fixture; ports the dev-standards `check-data-literals` gate to editor-inline feedback                                                                                                                          |
| [`@cassioss/no-number-suffix`](docs/rules/no-number-suffix.md)                   | Flags numeric suffixes in identifier names (`foo1`, `PAGE_1`, `sha256`) - ordinal suffixes encode position, not meaning                                                                                                                                                                                                               |
| [`@cassioss/no-undeclared-env-var`](docs/rules/no-undeclared-env-var.md)         | Requires every env var read (`process.env`, `import.meta.env`, `Bun.env`, `Deno.env.get()`) to be declared in `.env.example` - catches typos and undocumented requirements                                                                                                                                                            |
| [`@cassioss/no-dynamic-env-var`](docs/rules/no-dynamic-env-var.md)               | Warns on env reads through computed keys (`process.env[name]`), which no tool can check against `.env.example`                                                                                                                                                                                                                        |
| [`@cassioss/no-filename-number-suffix`](docs/rules/no-filename-number-suffix.md) | Flags numeric suffixes in file/directory path segments generated by careless refactors (`jobsBatch1.ts`, `jobsBatch2.ts`, `jobsBatch3.ts`)                                                                                                                                                                                            |
| [`@cassioss/unicode-guard`](docs/rules/unicode-guard.md)                         | Requires pure ASCII in identifiers and comments (`const cássio`, `// → done` fail) while all characters stay free in strings, templates, regexes, and JSX text - autofixes via NFKD letter folding plus a safe symbol table; Cyrillic/Greek/CJK/emoji report without a fix                                                            |
| [`@cassioss/no-internal-module-mocks`](docs/rules/no-internal-module-mocks.md)   | Bans `jest.mock`/`doMock`/`unstable_mockModule` on internal modules (relative paths, workspace packages, `@/` aliases), caps module mocks per spec file, and flags `spyOn`/`.mock*` stubs whose target resolves to an internal import - mock at real boundaries (MSW, fetch, browser APIs) instead of replacing the module under test |
| [`@cassioss/no-direct-fetch-stub`](docs/rules/no-direct-fetch-stub.md)           | Bans direct fetch stubbing in specs (`global.fetch =`, `spyOn(globalThis, 'fetch')`, `stubGlobal('fetch')`) - route through a testkit helper that rejects unmatched URLs and resets per test                                                                                                                                          |
| [`@cassioss/no-unasserted-actions`](docs/rules/no-unasserted-actions.md)         | Requires every DOM/user interaction (`fireEvent.*`, `user.click`, `dispatchEvent`, ...) inside an `it()`/`test()` block to be followed by an `expect()` in source order - a trailing click that asserts nothing is coverage theater                                                                                                   |

## Development

```bash
npm install
npm run check   # lint + typecheck + test + build
```

- Source lives in `src/`; tests are Jest + `RuleTester` specs (`*.spec.ts`).
- Build emits `dist/` via `tsup` (ESM + d.ts). `npm run build` is also wired
  into `prepare`/`prepack` so git-dependency installs and publishes ship
  built output.
- Commits must be conventional (`commitlint` runs on `commit-msg`).

## License

MIT - see [LICENSE](LICENSE).
