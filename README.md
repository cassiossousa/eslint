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
import cassiossPlugin from "@cassioss/eslint-plugin";

export default [...cassiossPlugin.configs.recommended];
```

`configs.recommended` is a self-contained array of flat config objects. It
registers the plugin inside scoped blocks, so no global `plugins` entry is
required. It enables:

- `@cassioss/no-long-conditional-chains` - error
- `@cassioss/no-lint-suppressions` - error
- `@cassioss/no-numeric-suffix` - error on every linted file

Individual rules can also be enabled in your own config blocks; see
[docs/rules](docs/rules).

## Rules

| Rule | What it does |
| ---- | ------------ |
| [`@cassioss/no-lint-suppressions`](docs/rules/no-lint-suppressions.md) | Bans `eslint-disable`, `@ts-ignore`, `biome-ignore`, `prettier-ignore`, `oxlint-disable`, `@ts-expect-error`, `@ts-nocheck` comments. |
| [`@cassioss/no-long-conditional-chains`](docs/rules/no-long-conditional-chains.md) | Flags maximal `\|\|` chains longer than `maxOperands` (default 5). |
| [`@cassioss/no-numeric-suffix`](docs/rules/no-numeric-suffix.md) | Flags numeric suffixes in file/directory path segments (`jobsBatch1.ts`, `v2/`, `data.2024.json`). |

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
