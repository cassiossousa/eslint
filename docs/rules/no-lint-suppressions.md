# no-lint-suppressions

Forbid lint/type suppression comments.

Banned patterns (matched inside comments only):

- `eslint-disable` (covers `eslint-disable-next-line`, `eslint-disable-line`,
  and block `/* eslint-disable */`)
- `oxlint-disable`
- `biome-ignore`
- `prettier-ignore`
- `@ts-ignore`
- `@ts-expect-error`
- `@ts-nocheck`

Suppression comments hide problems instead of fixing them, and they
compound: one disable silently masks every future violation on that line
or file. Fix the underlying code (or adjust the rule's config) instead.

## Options

The banned set is configurable per config scope:

```jsonc
// eslint.config.ts
'@cassioss/no-lint-suppressions': [
  'error',
  {
    allow: ['@ts-expect-error'], // permit this built-in pattern
    extra: ['my-custom-directive'], // ban an additional literal substring
  },
]
```

- `allow` - names of built-in patterns to permit. Valid names:
  `eslint-disable`, `oxlint-disable`, `biome-ignore`, `prettier-ignore`,
  `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`. Allowing all of them
  effectively disables the rule.
- `extra` - literal substrings to ban in addition to the built-ins
  (matched inside comments only, same as the defaults - not regex).

## Fails (error)

```ts
// eslint-disable-next-line no-console
console.log('hi');

/* eslint-disable */
const x = 1;
const y = 2; // also suppressed - block disables cover the rest of the file

const x = 1; // eslint-disable-line
// oxlint-disable-next-line no-unused-vars
const unused = compute();
// biome-ignore lint: reason
const z = 3;
// prettier-ignore
const w = { a: 1 };
// @ts-ignore
const t = whatever;
// @ts-expect-error
const u = whateverElse;
// @ts-nocheck
```

## Passes

```ts
// Suppression text inside string literals is NOT a comment - not flagged
const s = 'eslint-disable @ts-ignore';
const t = 'biome-ignore prettier-ignore';

// eslint-enable is not a ban pattern
/* eslint-enable */
const x = 1;

// eslint-env configures globals, it does not suppress rules
// eslint-env browser
```

## Notes

- Reports are anchored before the comment itself, so a disable directive
  cannot suppress the report about its own presence.
- Built-in patterns match as substrings, so `eslint-disable-next-line`
  and `eslint-disable-line` are covered by `eslint-disable`. `extra`
  entries are also substring matches - `eslint-suppress` catches
  `// eslint-suppress no-console`.
- There is no per-line exemption mechanism - that is the point of the
  rule. Scope-level relaxation goes through `allow`/`extra` options.
