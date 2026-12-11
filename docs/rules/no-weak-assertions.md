# no-weak-assertions

Forbid test blocks whose only assertions are weak presence checks.

A spec that renders a component and asserts
`expect(el).toBeInTheDocument()` proves the element mounted - nothing
about what it shows or does. When every matcher in an `it()`/`test()`
block is a presence check, the test is render-existence theater: it
passes when the component renders an empty shell, wrong text, or broken
behavior, and mutation testing exposes it because mutating strings,
conditionals, and handlers still leaves the element in the DOM.

## DOM-context requirement

Weak matchers only count as theater in a **rendered-DOM context**. A
block counts as DOM-context when it calls `render`/`renderHook`/
`renderIntoDocument`, a Testing Library query helper (`getBy*`,
`queryBy*`, `findBy*`, `getAllBy*`, `queryAllBy*`, `findAllBy*` -
including `screen.` and destructured forms), or asserts
`toBeInTheDocument` itself (inherently a DOM assertion).

This keeps pure-function contract specs legal:
`expect(findNode('x')).toBeNull()` states the contract directly - there
is no element whose existence is being faked. Only when the same weak
matchers appear alongside rendering/queries does the block prove
theater.

## What counts as weak

Default `weakMatchers`:

- `toBeInTheDocument`
- `toBeDefined`
- `toBeTruthy`
- `toBeNull` (including `.not.toBeNull()` - still an existence check)
- `toBeFalsy`

`toBeVisible` is deliberately NOT weak by default: it asserts rendered
state (visibility, not just presence) and is a legitimate sole
assertion for show/hide behavior. Add it via `weakMatchers` if your
codebase treats it as theater.

## What is inspected

Only direct `expect().to*()` chains inside `it()`/`test()` callbacks
(including `.each`, `.skip`, `.only`, `.concurrent` forms and
async/function-expression callbacks). A block is reported when it has
at least one assertion and **every** matcher is weak.

Not inspected:

- Blocks with zero direct `expect()` chains - custom assertion helpers
  (`expectJobTitlesRendered`, `fc.assert`, ...) own their own checks.
- Blocks mixing weak and strong matchers - one real assertion is enough.
- `expect()` calls outside test callbacks (helpers, `beforeEach`,
  `describe` bodies).
- Expects on non-`expect` receivers (`wrapper.toBeTruthy()`).

Chain modifiers `.not`, `.resolves`, `.rejects` are walked through, so
`expect(x).resolves.toBeDefined()` and `expect(el).not.toBeNull()`
count as weak.

## Options

```jsonc
// eslint.config.ts
'@cassioss/no-weak-assertions': [
  'error',
  {
    weakMatchers: ['toBeInTheDocument'], // replaces the default set
    testFunctions: ['it', 'test', 'check'], // extra callee names
  },
]
```

- `weakMatchers` - matcher names treated as weak. Replaces the default
  list entirely.
- `testFunctions` - callee names treated as test blocks. Replaces the
  default `['it', 'test']`.

The rule ships enabled at `error` for `**/*.spec.*` and `**/*.test.*`
in `configs.recommended`. Consumers whose e2e specs share the glob
(Playwright files legitimately assert `toBeVisible`) should scope the
rule off for those paths.

## Fails (error)

```ts
it('renders hero', () => {
  render(<Home />);
  expect(screen.getByRole('heading')).toBeInTheDocument();
});

it('loads panel', async () => {
  render(<Panel />);
  const data = await screen.findByTestId('data');
  expect(data).toBeDefined();
});

it('finds row', () => {
  render(<Table />);
  expect(screen.getByText('row')).not.toBeNull(); // still existence-only
});
```

## Passes

```ts
it('returns null on miss', () => {
  expect(findNode('x')).toBeNull(); // contract assertion, no DOM context
});

it('renders hero', () => {
  render(<Home />);
  expect(screen.getByRole('heading')).toBeInTheDocument();
  expect(screen.getByRole('heading')).toHaveTextContent('Cássio');
});

it('computes total', () => {
  expect(sum([1, 2, 3])).toBe(6);
});

it('renders list', () => {
  renderJobListLoaded(<List />); // custom helper owns assertions
});
```

## Notes

- The rule is syntactic: it does not know whether `toBeInTheDocument`
  came from `@testing-library/jest-dom` or a custom matcher - the name
  is what matters.
- A block with only `expect.assertions(n)` or `expect.hasAssertions()`
  has no `to*` matchers and is not flagged; `jest/expect-expect` owns
  that concern.
- Severity is `error` in `recommended`; relax per config scope if a
  codebase is mid-migration.
