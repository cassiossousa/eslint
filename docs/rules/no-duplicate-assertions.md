# no-duplicate-assertions

Forbid repeated assertions on the same target with the same matcher
(or an equivalent matcher) inside a single test block.

Asserting `expect(el).toBeInTheDocument()` and then
`expect(el).toBeVisible()` two lines later adds no coverage - `toBeVisible`
already implies presence. Two identical `expect(x).toBe(1)` calls are
pure noise: the second one can only fail if the first already failed,
so it can never catch a bug the first missed. Duplicates usually mean
a merge artifact, a copy-pasted assertion block, or an edit that
forgot to update the first call.

The rule ships enabled at `error` for `**/*.spec.*` and `**/*.test.*`
in `configs.recommended`, with the same e2e exemption as the other
spec-file rules.

## What is reported

Two `expect(...).<matcher>(...)` chains inside the same test block
where both the **target expression** (whitespace-normalized source
text of the `expect()` argument, TS wrappers stripped) and the
**matcher key** match:

- Exact repeat: same matcher name, same negation (`.not`), same
  argument source - `expect(x).toBe(1)` twice, or
  `expect(mock).toHaveBeenCalledWith('a', 1)` twice.
- Presence-equivalent pair: `toBeInTheDocument` and `toBeVisible` on
  the same target in either order - the only cross-matcher
  equivalence group the rule knows.

Matcher arguments participate in the key as normalized source text,
so `toHaveTextContent('a')` vs `('b')` are different assertions, and
`toHaveBeenCalledWith(makeArg(1))` vs `(makeArg(2))` likewise. Two
calls with textually identical arguments still dedupe even when the
argument is a call expression.

Assertions inside `waitFor(() => expect(...))` callbacks within the
test block are compared against assertions elsewhere in the block.
`expect.soft(...)` chains are checked identically.

## What is not reported

- Assertions on different targets, or with different matcher names
  outside the presence group.
- Repeated assertions across different test blocks - each `it`/`test`
  is evaluated independently.
- Negated vs positive pairs on the same matcher - `.not` is part of
  the key, so `expect(x).toBe(1)` and `expect(x).not.toBe(1)` are
  different claims.
- Calls to non-`expect` assertion helpers.
- Anything outside spec/test files.

## Options

```jsonc
// eslint.config.ts
'@cassioss/no-duplicate-assertions': [
  'error',
  { testFunctions: ['it', 'test'] },  // default
];
```

## What the rule cannot see

- Whether two assertions on the same target are semantically
  equivalent when the matcher is custom or wrapped
  (`expect(el).toHaveTextContent(normalize('x'))`).
- Assertions spread across `beforeEach` + test body or helper
  functions - only same-block pairs are compared.
- Cross-property pairs like `container` vs `container.innerHTML` -
  that needs DOM semantics a syntactic rule cannot see.
