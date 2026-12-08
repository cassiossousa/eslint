# max-leaf-conditions

Disallow logical expressions with more than 4 leaf conditions across `&&`,
`||`, and `??`.

Long condition chains hide precedence, invite copy-paste drift, and are
almost always better expressed as named steps. The rule counts the _leaf
conditions_ of each _maximal_ logical expression: it flattens through every
enabled operator (`&&`, `||`, `??`), so mixed and parenthesized chains count
together. `a && b && c && d && e` is 5 leaves and fails; `(a && b) || (c &&
d)` is 4 leaves and passes.

Threshold: **more than `maxOperands` leaf conditions fails.** The default
is **4**; consumers can override it per config scope, since ESLint rule
options are scoped to each `files` entry:

```jsonc
// eslint.config.ts - stricter for app sources, default elsewhere
{
  "files": ["apps/*/src/**"],
  "rules": {
    "@cassioss/max-leaf-conditions": ["error", { "maxOperands": 3 }],
  },
}
```

`maxOperands` counts leaf conditions, not operators: `a && b` is 2 leaves,
`a && b && c` is 3. So `maxOperands: 2` allows a single binary expression
but flags any longer chain; the schema minimum is `1` (rejects `0`,
negatives, and non-integers at config validation).

## Operators allowlist

The `operators` option selects which logical operators flatten into the
leaf count (default: all three). An unlisted operator is opaque - its whole
sub-expression counts as **one** leaf, and it never roots a count of its
own:

```jsonc
// eslint.config.ts - only || chains are bounded; && and ?? stay free-form
{
  "rules": {
    "@cassioss/max-leaf-conditions": ["error", { "operators": ["||"] }],
  },
}
```

With `operators: ["||"]`, `a && b && c && d && e` is not checked at all,
while `(a && b && c && d && e) || f` counts the `&&` group as a single leaf
(2 total) and `a || b || c || d || e` still fails with 5 leaves.

## Boolean-dispatch operands

An operand that dispatches over an array literal is not one opaque leaf -
it stands for one condition per element, so hiding a chain inside a bag
cannot shrink the count:

- `.some()` / `.every()` on an `ArrayExpression` contribute the element
  count (`[a, b, c].some(f)` counts as 3 leaves - it IS an OR over the
  elements).
- `.includes(true)` / `.includes(false)` on an `ArrayExpression` likewise
  contribute the element count (a membership test over a bag of booleans).
- `.includes(x)` with a non-boolean argument, `.map()` chains, and
  identifier receivers stay at 1 leaf - they are data lookups, not
  per-element conditions.

```ts
const label = ready && [p(), q(), r(), s(), t()].some(Boolean); // 6 leaves - fails
const label = ok && [a, b].some(Boolean); // 3 leaves - passes
```

This pairs with [`no-boolean-dispatch`](no-boolean-dispatch.md), which bans
the evaluated-condition variants outright; the leaf count stays honest for
the data-predicate cases this rule allows.

## Fails (error)

```ts
// 5 leaf conditions in one maximal chain
const label = a && b && c && d && e;
const label = a || b || c || d || e;
const label = a ?? b ?? c ?? d ?? e;

// Mixed enabled operators flatten into one leaf count - 8 leaves
const label = (a && b && c && d) || (e && f && g && h);

// Parentheses do not reset the count
const label = a || b || c || d || e;

// The chain may sit inside other operators; it is still maximal
const label = a && (b || c || d || e || f);

// Two independent violations report separately
const x = a && b && c && d && e;
const y = p || q || r || s || t;
```

## Passes

```ts
const label = a && b; // 2 leaves
const label = a || b || c || d; // exactly 4 - at the limit

// Short groups nested inside a longer one are not double-reported:
// only the outermost maximal chain is evaluated
const ok = (a && b) || (c && d); // 4 leaves

// With operators: ["||"], && and ?? groups are opaque single leaves
const ok = a && b && c && d && e;
const ok = (a && b && c && d && e) || f; // 2 leaves
```

## Fix

Split the chain into named steps so each condition is visible:

```ts
const hasRole = user.isAdmin || user.isOwner;
const isActive = account.enabled && !account.suspended;
const canEdit = hasRole && isActive && withinQuota;
```

## What the rule cannot see

- It counts syntax leaves, not semantics: `a && b && c && d` passes at the
  default limit even if the conditions are unrelated. Use `maxOperands` or
  named intermediates for stricter scopes.
- Dispatch arity counts array _elements_, not how many are conditions:
  `[data1, ..., data9].some(pred)` inside a chain contributes 9 leaves even
  though the callback holds the real predicate. Extract a named step when
  that fires.
- Ternaries, `if` conditions, and comma expressions are not logical
  expressions and are not counted.
