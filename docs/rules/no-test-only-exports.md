# no-test-only-exports

Forbid exports whose leading doc/line comment admits they exist only
for tests - markers like "for specs", "for tests", "spec-only",
"test-only", "exported for testing".

An export that exists solely so a spec can poke at internals is a
leaky seam: it widens the module's public surface for the test's
convenience, invites the test to assert implementation details
instead of behavior, and drifts silently because nothing exercises
the export outside specs. The career-hub case was storage keys
exported with `@public - exported for specs` - the fix was to delete
the export and drive the spec through the real public API
(`saveSettings()`/`getSettings()`), which is what the rule pushes
everyone toward.

Unlike the spec-file rules, this one applies **everywhere** - the
violation is in the source file, not the spec.

## What is reported

`export` declarations (`export const/function/class`, `export { ... }`
lists, `export default`) in non-test files whose immediately preceding
comment - line or block, JSDoc included - matches a marker pattern.

The default marker patterns (case-insensitive regexes matched against
raw comment text):

- `\b(for|in|by|used by)\s+(specs?|tests?)\b` - "exported for specs",
  "used by tests", "in spec files"
- `\b(spec|test)[-_ ]?only\b` - "spec-only", "test only",
  "spec_only"

Because matching is substring-regex on comment text, any phrasing that
embeds those shapes trips the rule - including `@public - exported for
specs`, which is exactly the annotation that motivated it.

## What is not reported

- Exports with no marker comment, or comments describing real
  behavior (`/** Persists settings to storage. */`).
- `@public` on its own - the tag alone does not admit test intent.
- Non-exported declarations - the rule only fires on the public seam.
- Files under test/helper paths: any path segment named `test`,
  `tests`, `testkit`, `__tests__`, `e2e`, `mock`, or `mocks`, plus
  `*.spec.*`/`*.test.*` files - helpers legitimately serve specs.
- Comments separated from the export by another statement - only
  comments directly before the export node are inspected.

## Options

```jsonc
// eslint.config.ts
'@cassioss/no-test-only-exports': [
  'error',
  {
    // Regex sources replacing the two defaults wholesale.
    markers: ['\\bfor\\s+specs?\\b', '\\btest[-_ ]?only\\b'],
  },
];
```

## What the rule cannot see

- Exports that are _de facto_ test-only (zero non-test importers)
  but carry no admitting comment - that requires import-graph
  analysis this rule does not do. The comment marker is the
  contract: if you export for tests, say so, and the rule makes you
  confront it.
- Re-exports (`export { x } from './y'`) - only local declarations
  and export lists are checked.
- Marker phrasing outside the configured regexes - extend `markers`
  for repo-specific idioms.
