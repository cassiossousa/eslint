# no-failure-masking

Forbid patterns that turn a failure into a reported success.

A "failed-but-marked-successful" path is any construct where an error or
non-zero exit is silently discarded, so the run, step, or operation
appears to have succeeded when it did not. This rule is deliberately
stricter than ESLint's `no-empty`: a `catch` block containing only a
comment still counts as empty, because a comment documents intent but
leaves no observable trace of the failure.

## JS/TS checks

### Empty catch clauses

`try/catch` where the `catch` body has no statements - with or without a
comment, with or without a binding:

```ts
try {
  risky();
} catch {} // error

try {
  risky();
} catch (e) {
  // intentionally ignored - still an error
}
```

Handle the failure instead: log it, rethrow (possibly wrapped), return an
explicit fallback from an enclosing function, or remove the `try` if the
call cannot actually fail.

### Silent catch clauses

A `catch` body made only of `return` statements that produce constants
or effect-free expressions converts the failure into a value with no
observable trace - same defect as an empty catch, one level subtler:

```ts
function load() {
  try {
    return JSON.parse(raw);
  } catch {
    return null; // error - silent
  }
}

function load() {
  try {
    return JSON.parse(raw);
  } catch (e) {
    console.warn('bad json', e);
    return null; // ok - observable effect present
  }
}
```

Any `CallExpression`/`NewExpression`/`AwaitExpression`/`YieldExpression`/
assignment/update/tagged template/`import()`/`throw`, or any non-`return`
statement inside the catch makes it handled. `catch { if (x) return 1;
return 2; }` is not flagged (branching is review territory), and neither
is `catch { return computeFallback(); }`.

### Silent promise rejection handlers

`.catch(handler)` and `.then(onOk, handler)` where the handler is a
function that produces no observable effect: an empty body, or a body
that only returns a constant/pure value. "Observable effect" means the
handler contains a call, `new`, `await`/`yield`, an assignment/update, a
tagged template, `import()`, or a `throw` - or any non-`return`
statement.

```ts
promise.catch(() => {}); // error
promise.catch(() => null); // error
promise.catch(() => 'fallback'); // error
promise.then(ok, (e) => e.message); // error
promise.catch((e) => {
  return;
}); // error
```

```ts
promise.catch((e) => console.warn(e)); // ok - observable
promise.catch((e) => reportError(e)); // ok - call
promise.catch(externalHandler); // ok - opaque reference, not inspected
promise.catch(() => computeFallback()); // ok - call counts as handled
promise.then(ok, (e) => {
  log(e);
  return null;
}); // ok - non-return stmt
```

Note the boundary: a handler that _returns_ a computed value still counts
as handled even though it converts failure into data - value-returning
catches are a review concern, not something syntax can judge.

## Text checks (non-JS files)

For files ESLint can only stub-parse, the rule scans the raw text. GitHub
Actions `${{ ... }}` expression spans are masked before matching, so
boolean `||` inside expressions cannot false-positive.

### `.github/workflows/*.{yml,yaml}`

- `continue-on-error: true` - a failed step/job reports `conclusion:
success` while `outcome` stays `failure`; the canonical
  failed-but-marked-successful mechanism.
- `|| true` / `|| :` / `|| exit 0` / `|| return 0` inside `run:` shell.
- `set +e` inside `run:` blocks - disables errexit for everything that
  follows in the step.
- `if-no-files-found: warn` or `if-no-files-found: ignore` on artifact
  uploads - a missing required artifact should fail loudly (`error`).

### Shell files (`*.sh`, `*.bash`, `*.zsh`, `Makefile`, `*.mk`, `.husky/*`)

- `|| true` / `|| :` / `|| exit 0` / `|| return 0` - discards the exit
  status. Under `set -e` this is sometimes deliberate, but the failure
  still leaves no trace; prefer `if ! cmd; then ...; fi` or capturing
  `$?` explicitly.
- `set +e` - disables errexit for everything that follows.

### `package.json`

- `|| true` / `|| :` / `|| exit 0` / `|| return 0` inside script values.

### `*.html`

- `catch (e) {}` (or comment-only body) inside inline `<script>` blocks.

## What this rule cannot see

- Python `except: pass` (use Ruff `S110`/`S112` there).
- `cmd || handle_failure` and other explicit fallbacks - handled failure
  is fine.
- `catch` blocks that swallow semantically without a constant-only shape
  (e.g. `catch (e) { results.push(e); }`) - only _silent_ handlers are
  flagged, and only when every statement is an effect-free `return`.
- `process.exit(0)` after an error, `Promise.allSettled` results ignored,
  and CI-level masking outside the scanned file types.

## Options

None. Scope-level relaxation is not offered - the banned set is the
point of the rule.
