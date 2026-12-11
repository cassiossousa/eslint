# no-presence-only-tests

Require strong behavioral, value, attribute, or argument assertions in
DOM-context test blocks. Presence-only, tautological, and bare-call
assertions are test theater: they pass when the component renders nothing
meaningful, and swapping `toBeInTheDocument` for `toBeVisible`,
`toBeEnabled`, or `toBeNull` does not make them substantive.

## What it checks

For every `it()`/`test()` block (including `.each`, `.skip`, `.only`,
`.concurrent`) that has at least one direct `expect()` chain:

1. **DOM-context gate.** The rule only applies when the block renders or
   queries the DOM (`render`, `renderHook`, `renderIntoDocument`,
   `*By*` Testing Library queries, `fireEvent`, `userEvent`, `user.*`),
   uses `toBeInTheDocument`, **or the file imports
   `@testing-library/*`**. The file-level signal keeps custom render
   helpers (`renderWithProviders`, etc.) from hiding weak assertions
   behind an unrecognized call shape. Pure-function specs in files
   without Testing Library imports are exempt - `expect(fn()).toBeNull()`
   states a contract, it is not element-existence theater.
2. **Strong assertion required.** At least one matcher must be in the
   strong allowlist (below). Everything else - `toBeInTheDocument`,
   `toBeVisible`, `toBeEnabled`, `toBeDisabled`, `toBeEmpty`,
   `toBeEmptyDOMElement`, `toBeSelected`, `toBeInvalid`, `toBeRequired`,
   `toBeNull`, `toBeUndefined`, `toBeDefined`, `toBeTruthy`, `toBeFalsy`,
   `toBePartiallyChecked`, bare `toHaveBeenCalled` - is weak.
3. **Tautology.** A text query (`*ByText`) paired with
   `toHaveTextContent`/`toBe` repeating the same literal, or an
   accessible-name query (`*ByLabelText`, `*ByAltText`, `*ByTitle`, or
   `*ByRole` with a `name` option) paired with `toHaveAccessibleName`
   repeating it, reports `tautologicalText`. The pairing is
   property-matched: querying by accessible name does **not**
   tautologize a `toHaveTextContent` assert, because `aria-label` and
   visible text can legitimately differ. `*ByPlaceholderText` and
   `*ByDisplayValue` literals are neither text content nor accessible
   name, so they have no tautology pairing. Await, TS cast/satisfies/
   non-null, and optional-chain wrappers around the `expect()` argument
   are unwrapped first - `expect(await screen.findByText('X'))` cannot
   hide the tautology. `expect.soft(...)` chains (Vitest) are inspected
   identically. String literals include no-substitution template
   literals; regexes, variables, and interpolated templates are not
   comparable and never tautologize.
4. **Bare call.** `expect(mock).toHaveBeenCalled()` with no arguments
   reports `bareCallAssertion` - assert `toHaveBeenCalledWith(...)` or
   `toHaveBeenCalledTimes(...)` to prove the call did the right thing.

Blocks with zero direct `expect()` chains (custom assertion helpers own
the check) are not inspected. Expects outside test callbacks are ignored.

## Strong matchers

Value/content: `toHaveTextContent`, `toHaveValue`, `toHaveDisplayValue`,
`toContainHTML`, `toHaveLength`, `toContain`, `toContainEqual`, `toMatch`,
`toBe`, `toEqual`, `toStrictEqual`, `toMatchObject`, `toBeInstanceOf`,
`toThrow`.

Attributes/semantics/state: `toHaveAttribute`, `toHaveAccessibleName`,
`toHaveAccessibleDescription`, `toHaveClass`, `toHaveStyle`, `toBeChecked`,
`toHaveFocus`.

Calls: `toHaveBeenCalledWith`, `toHaveBeenCalledTimes`,
`toHaveBeenNthCalledWith`, `toHaveBeenLastCalledWith`, `toHaveReturnedWith`.

Comparisons: `toBeGreaterThan`, `toBeGreaterThanOrEqual`, `toBeLessThan`,
`toBeLessThanOrEqual`, `toBeCloseTo`.

The list is fixed - there is no option to widen it. If a matcher is
missing, the test fails safe (it is treated as weak) and the fix is a
real assertion, not a config change.

## Examples

Error:

```ts
it('renders the title', () => {
  render(<JobCard job={job} />);
  expect(screen.getByText('Engineer')).toBeVisible(); // weak only
});
```

```ts
it('renders', () => {
  render(<A />);
  expect(screen.getByText('Hi')).toHaveTextContent('Hi'); // tautology
});
```

```ts
it('calls back', () => {
  render(<Btn onDone={fn} />);
  fireEvent.click(screen.getByRole('button'));
  expect(fn).toHaveBeenCalled(); // bare call
});
```

OK:

```ts
it('renders the title', () => {
  render(<JobCard job={job} />);
  expect(screen.getByRole('heading')).toHaveTextContent('Engineer');
});
```

```ts
it('calls back', () => {
  render(<Btn onDone={fn} />);
  fireEvent.click(screen.getByRole('button'));
  expect(fn).toHaveBeenCalledWith(job.id);
});
```

## Options

```js
'@cassioss/no-presence-only-tests': [
  'error',
  { testFunctions: ['it', 'test', 'itFor'] }, // extra test-block names
];
```

The rule ships enabled at `error` for `**/*.spec.*` and `**/*.test.*`
in `configs.recommended`, exempted `off` for `**/e2e/**` and
`**/*.e2e.*` by the built-in e2e block.

## What this rule cannot see

- Assertions hidden inside custom helper functions - a block that only
  calls `expectJobTitlesRendered()` produces no direct `expect()` chains
  and is skipped. Pair this rule with mutation testing: a helper that
  only checks presence will not kill mutants.
- Whether a strong-looking assertion actually kills mutants
  (`toHaveTextContent` on static fixture text can still be shallow).
  `check-mutation-diff`/Stryker is the arbiter of test quality; this
  rule is the fast static filter.
- Tautologies through non-literal arguments (variables, regexes,
  interpolated templates) - the check requires identical static strings
  on both sides.
- Tautologies through indirection the rule cannot see: assigning the
  queried element to a variable first (`const el = await
screen.findByText('X'); expect(el).toHaveTextContent('X')`), custom
  query wrappers, or assertions hidden inside helper functions.
- Cross-property coincidences: `getByLabelText('Email')` +
  `toHaveTextContent('Email')` is legal by design (label text and text
  content are different properties) even though the literals match.
