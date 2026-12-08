# no-boolean-dispatch

Forbid packing evaluated conditions into arrays and aggregating the bag with
`.some()` / `.every()` / `.includes()` / `.find()` / `.filter()`, forbid
`.includes(true|false)` on any receiver, and forbid `.map().some(Boolean)`-
style deferred evaluation.

Agents reach for this shape when a branch limit (leaf counters, cyclomatic
or cognitive complexity) fires: moving `a() || b() || c()` into
`[a(), b(), c()].includes(true)` keeps every condition but makes it
invisible to every syntax-counting gate - and the result is worse code:
eager evaluation instead of short-circuiting, a double-negative return,
and conditions stored as data. The rule exists so the honest refactors
(named steps, early returns, predicate tables, lookup maps) are the path
of least resistance.

## What gets flagged

### Condition sets

An array literal where **most elements are already-evaluated conditions**
(predicate-named calls like `isValid()`/`hasRole()`, logical expressions,
`!x`, comparisons, ternaries) and there are at least `minOperands` of them
(default **3**), consumed by an aggregation method:

```ts
// Fails - 3 evaluated conditions hidden in a bag
const any = [isAdmin(), isActive(), withinQuota()].some(Boolean);
const all = [isAdmin(), isActive(), withinQuota()].every(Boolean);
const first = [isAdmin(), isActive(), withinQuota()].find(Boolean);
const truthy = [isAdmin(), isActive(), withinQuota()].filter(Boolean);
const hit = [isAdmin(), isActive(), withinQuota()].includes(flag);
```

The same bag behind a single-assignment alias is resolved through scope
analysis and still flagged:

```ts
const triggered = [isA(), isB(), isC()];
const any = triggered.some(Boolean); // fails
```

### Boolean-literal membership

`.includes(true)` / `.includes(false)` is the signature dodge - it appears
on literals, identifiers, `.map()` chains, anywhere:

```ts
const any = [isA(), isB(), isC()].includes(true); // fails
const any = flags.includes(false); // fails
const any = preds.map((p) => p(x)).includes(true); // fails
```

### Deferred `.map()` evaluation

Mapping a collection and then checking the results with a Boolean or
identity callback evaluates every item eagerly and hides the branch count:

```ts
const all = runs.map((run) => runWorkspace(run)).every(Boolean); // fails
const any = runs.map((run) => runWorkspace(run)).some((x) => !!x); // fails
```

## Passes

```ts
// Truthiness bags over DATA are not condition sets - identifiers and
// member expressions are not condition-shaped
const hasFilters = [level, location, area, preset, search].some(Boolean);

// Real predicates over data are legitimate nesting
const any = [getA(), getB(), getC()].some(isValid);
const any = items.map(getName).some(isValidName);
const has = items.map(getId).includes(targetId);

// Aliased .map() results are data - naming the intermediate is the fix
const results = runs.map((run) => runWorkspace(run));
const allOk = results.every(Boolean);

// Non-boolean membership is a lookup, not a condition
const has = arr.includes(id);
const has = ['a', 'b', 'c'].includes(kind);

// Below minOperands (default 3)
const any = [isA(), isB()].some(Boolean);

// The blessed idiom: an array of predicate FUNCTIONS is lazy,
// short-circuiting, and extensible - not an evaluated bag
const TRIGGER_RULES = [
  (check, ctx) => hasCiTrigger(check, ctx),
  (check, ctx) => hasPrePushTrigger(check, ctx),
];
const triggered = TRIGGER_RULES.some((rule) => rule(check, context));
```

## Options

```jsonc
// eslint.config.js
{
  "rules": {
    "@cassioss/no-boolean-dispatch": ["error", { "minOperands": 4 }],
  },
}
```

`minOperands` (integer, minimum `2`, default `3`) is the minimum number of
condition-shaped elements an array literal must contain to count as a
condition set. It also requires a majority: 3 conditions inside 7 elements
mostly made of data does not flag.

## Fix

Name the conditions instead of storing them:

```ts
// Before
const triggered = [
  hasCiCommand(context.ciCommands, check),
  hasPreCommitCommand(context.preCommitCommands, check),
  isInVerifySuite(check, context),
  isInPrePush(check, context),
  isInPlan(check, context),
];
return !triggered.includes(true);

// After - predicate table: lazy, short-circuiting, one line per trigger
const TRIGGER_RULES = [
  (check, ctx) => hasCiCommand(ctx.ciCommands, check),
  (check, ctx) => hasPreCommitCommand(ctx.preCommitCommands, check),
  (check, ctx) => isInVerifySuite(check, ctx),
  (check, ctx) => isInPrePush(check, ctx),
  (check, ctx) => isInPlan(check, ctx),
];
return !TRIGGER_RULES.some((isTriggered) => isTriggered(check, context));
```

Other accepted shapes: early-return guard clauses (each `if` stays under
the complexity budget), named boolean intermediates
(`const isTriggered = a() || b();`), lookup maps for finite case sets, or
splitting the function.

## What the rule cannot see

- **Aliased `.map()` chains**: `const results = xs.map(f); results.every(
Boolean)` passes - but that is the _sanctioned_ escape, because naming
  the intermediate is exactly the readable outcome the rule pushes toward.
- **Cross-function bags**: a condition array built in one function and
  dispatched in another is invisible to per-file analysis.
- **Non-predicate-named producers**: `[getFlagA(), getFlagB()].some(
Boolean)` passes because `getFlagA` does not look like a predicate -
  the syntactic heuristic cannot know return types.
- **Opaque receivers**: `bag.find(Boolean)` or `bag.some(Boolean)` where
  `bag` is a parameter, import, or reassigned binding cannot be inspected -
  only literals and provably-single-definition aliases are resolved.
- **Reassigned or multi-def bindings** are not resolved through scope
  analysis; only single-definition, never-reassigned `const`/`let`
  initializers are inspected.
