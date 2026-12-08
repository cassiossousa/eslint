# no-long-conditional-chains

Disallow `||` fallback chains longer than 5 operands.

Long truthy/falsy cascades hide precedence, invite copy-paste drift, and
are almost always better expressed as named steps. The rule counts the
operands of each _maximal_ `||` chain: parentheses are flattened by the
parser, while `&&` and `??` bound the chain so each pure `||` group is
counted separately.

Threshold: **more than `maxOperands` operands fails.** The default is
**5**; consumers can override it per config scope, since ESLint rule
options are scoped to each `files` entry:

```jsonc
// eslint.config.ts - stricter for app sources, default elsewhere
{
  "files": ["apps/*/src/**"],
  "rules": {
    "@cassioss/no-long-conditional-chains": ["error", { "maxOperands": 3 }],
  },
}
```

`maxOperands` counts flattened operands, not `||` tokens: `a || b` is 2
operands, `a || b || c` is 3. So `maxOperands: 2` allows a single `||`
but flags any longer cascade; the schema minimum is `1` (rejects `0`,
negatives, and non-integers at config validation).

## Fails (error)

```ts
// 6 operands in one maximal chain
const label = a || b || c || d || e || f;

// Parentheses do not reset the count - still 6 flattened operands
const label = a || (b || c) || d || e || f;

// The chain may sit inside other operators; it is still maximal
const label = a && (b || c || d || e || f || g);

// Mixing && operands into the chain still counts them all
const label = a || (b && c) || d || e || f || g;

// Two independent violations report separately
const x = a || b || c || d || e || f;
const y = p || q || r || s || t || u;
```

## Passes

```ts
const label = a || b; // 2 operands
const label = a || b || c || d || e; // exactly 5 - at the limit

// && and ?? bound the chain: three separate 3-operand groups
const ok = (a || b || c) && (d || e || f);

// ?? is a different operator - unlimited length is fine
const fallback = a ?? b ?? c ?? d ?? e ?? f;

// A short chain nested inside a longer one is not double-reported:
// only the outermost maximal chain is evaluated
const ok = a || b || c || d || e; // 5 operands total
```

## Fix

Split the cascade into named steps so each fallback is visible:

```ts
const primary = a ?? b;
const secondary = c ?? d;
const label = primary || secondary || e;
```
