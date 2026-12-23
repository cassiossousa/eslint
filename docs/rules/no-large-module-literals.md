# no-large-module-literals

Disallow module-level array/object literals with more than `maxElements`
entries (default 15).

Giant inline data inflates review diffs, bypasses content gates, and
usually wants to be a data file, generated artifact, or typed fixture.
This rule ports the dev-standards `check-data-literals` gate to
editor-inline feedback.

## What counts

Only declarations sitting **directly on `Program`** are checked -
literals inside functions, blocks, classes, and object methods are
exempt by construction. `export const` counts (it is still a module-level
declaration). Each declarator in a multi-declarator statement is checked
independently. `let`/`var` count the same as `const`.

The initializer is unwrapped through `as`, `satisfies`, type assertions,
non-null assertions, and chain expressions before counting - `as const`
does not hide a literal. Arrays count `elements` (including holes and
the trailing-comma-free length); objects count `properties`.

## Options

```jsonc
// eslint.config.ts
'@cassioss/no-large-module-literals': ['error', { maxElements: 15 }]
```

- `maxElements` - maximum allowed entries per literal (integer >= 1,
  default 15). Exactly at the limit passes.

## Exemptions

There is no exempt list inside the rule - data-by-design surfaces are
expressed through standard ESLint `files` scoping:

```ts
{
  files: ['**/i18n/locales/**', '**/data/**', '**/mocks/**', '**/generated/**'],
  rules: { '@cassioss/no-large-module-literals': 'off' },
}
```

This mirrors the gate's exempt fragments (`i18n/locales`, `/data/`,
`/contract/`, `mocks`, `generated`, `testkit`, `*.spec.*`, `*.d.ts`).

## Fails (error)

```ts
const ROUTES = [/* 16 entries */];

export const STATUS_LABELS = {/* 16 properties */};

const data = [/* 20 entries */] as const;
```

## Passes

```ts
const ROUTES = [/* 15 entries - at the boundary */];

function build() {
  const data = [/* 100 entries - function scope is exempt */];
  return data;
}

const data = await fetchRoutes(); // not a literal
```

## Notes

- Reports anchor on the declarator name with the element count and the
  configured max in the message.
- The rule is parser-agnostic AST (Program/VariableDeclaration/
  ArrayExpression/ObjectExpression) - it works under espree and
  typescript-eslint alike; TS wrapper nodes are unwrapped explicitly.
- Coverage note: it only sees files your ESLint config lints. The
  dev-standards gate additionally scans `scripts/*.mjs` and other
  non-linted surfaces; consumers that drop the gate should add a scoped
  config block for those paths or accept the narrower coverage.
