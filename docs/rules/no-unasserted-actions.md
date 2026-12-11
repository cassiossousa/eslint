# no-unasserted-actions

Forbid interaction calls inside test blocks that are not followed by an
assertion anywhere later in the same test.

A test that clicks a button, types into a field, or dispatches a DOM
event and then ends without `expect(...)` proves only that the code did
not throw. It is the classic "test theater" shape: the interaction is
the _setup_ for an assertion, and when the assertion is missing the
test passes while the behavior it claims to cover can be completely
broken. The DashboardStats retry regression was exactly this -
`fireEvent.click(retry)` as the last statement of the test.

The rule ships enabled at `error` for `**/*.spec.*` and `**/*.test.*`
in `configs.recommended`, with a built-in exemption that turns it (and
the other spec-file rules) `off` for `**/e2e/**` and `**/*.e2e.*`.

## What is reported

Interaction calls inside `it`/`test`/`it.each`/`test.each` blocks
(configurable via `testFunctions`) that have **no `expect()` call
anywhere after them** in the same block:

- Member calls whose property name is a user-event/fire-event method:
  `click`, `dblClick`, `tripleClick`, `type`, `keyboard`, `clear`,
  `selectOptions`, `tab`, `hover`, `unhover`, `upload`, `paste`,
  `pointer`, `dispatchEvent` - covers `user.click(...)`,
  `userEvent.type(...)`, `fireEvent.click(...)`, and
  `element.click()`/`el.dispatchEvent(...)` on any receiver.
- Direct `fireEvent(node, event)` calls.

"After" is positional: an `expect` earlier in the block does not
satisfy a later interaction. One trailing `expect` covers every
interaction before it, so sequences like "type field A, type field B,
assert both" stay legal.

## What is not reported

- Interactions wrapped inside an `expect` argument
  (`expect(() => user.click()).toThrow()`), including
  `expect(...).rejects`/`.resolves` chains - the expectation itself
  is the assertion.
- Test blocks with no interactions at all.
- `beforeEach`/`beforeAll`/`describe` callbacks and other non-test
  scopes - the rule scans test bodies only, and never descends into
  nested test blocks.
- `userEvent.setup()` and member methods outside the interaction set
  (`focus`, `remove`, ...).
- Anything outside spec/test files.

## Options

```jsonc
// eslint.config.ts
'@cassioss/no-unasserted-actions': [
  'error',
  { testFunctions: ['it', 'test', 'it.each'] },  // default: it, test
];
```

`testFunctions` extends the callee names treated as test blocks; the
interaction method list is fixed.

## What the rule cannot see

- Assertions hidden behind helper functions (`expectResult()` wrapping
  `expect`) or custom assertion libraries that do not call `expect`.
- Whether the assertion actually _covers_ the interaction - it checks
  ordering and presence only, not semantics.
- Interactions performed through aliased imports
  (`import { click as c }`) or fully dynamic dispatch.
- Member calls named like interaction methods on non-DOM objects
  (`mock.click()`) - the rule is name-based and will flag them; rename
  or restructure if that produces noise.
