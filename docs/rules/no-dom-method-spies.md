# no-dom-method-spies

Forbid `jest.spyOn`/`vi.spyOn` on DOM plumbing methods of non-global
receivers: `dispatchEvent`, `addEventListener`,
`removeEventListener`, `querySelector`, and `querySelectorAll`.

Spying on these methods replaces the real DOM machinery the
production code depends on. `jest.spyOn(field.element,
'dispatchEvent')` to make an event "throw" does not test error
handling - it tests that the code survives a DOM that cannot exist.
The spec then passes while the real write path is broken, which is
the exact shape the anti-test-theater rules exist to catch. If a
component genuinely needs to observe DOM events, assert through the
real boundary (render, fire, observe) or inject the dependency.

The rule ships enabled at `error` for `**/*.spec.*` and `**/*.test.*`
in `configs.recommended`, with the same e2e exemption as the other
spec-file rules.

## What is reported

`<ns>.spyOn(<target>, '<method>')` where `<ns>` is a configured mock
namespace (default `jest`) and `<method>` is in the DOM-method set -
unless `<target>` unwraps to an allowed global receiver name.

Targets are compared as source text after stripping TS wrappers
(`!`, `as`, `satisfies`, parens, `await`). `Element.prototype`,
element variables (`el`, `field.element`, `container.firstChild`),
and `document.querySelector`-style member targets are all flagged -
only bare global identifiers are exempt.

## What is not reported

- `jest.spyOn(window, ...)`, `jest.spyOn(document, ...)`,
  `jest.spyOn(globalThis, ...)`, `jest.spyOn(self, ...)`,
  `jest.spyOn(global, ...)` - the JS boundary globals are exempt for
  **every** method, matching the fetch-stub rule's boundary
  carve-out - `jest.spyOn(document, 'querySelector')` passes because
  `document` is a bare global identifier. Member-expression receivers
  like `document.body` are still flagged.
- Spies on non-DOM methods (`jest.spyOn(field.element, 'value',
'set')`, `jest.spyOn(apiClient, 'getJson')`) - object spies are a
  different, legitimate tool.
- Direct calls (`el.dispatchEvent(...)`) and plain assignments -
  only the `spyOn` primitive is banned.
- `jest.replaceProperty` and other mocking primitives.
- `vi.spyOn` unless `vi` is added to `mockNamespaces`.
- Non-literal method arguments (`jest.spyOn(el, methodName)`).
- Anything outside spec/test files.

## Options

```jsonc
// eslint.config.ts
'@cassioss/no-dom-method-spies': [
  'error',
  {
    mockNamespaces: ['jest'],   // default; add 'vi' for Vitest
    methods: ['dispatchEvent', 'addEventListener', 'removeEventListener',
              'querySelector', 'querySelectorAll'],  // replaces default
    allowGlobals: ['window', 'document', 'globalThis', 'self', 'global'],
    // ^ extends the built-in global list - entries are ADDED, not replaced
  },
];
```

`mockNamespaces` and `methods` replace their defaults wholesale;
`allowGlobals` adds receiver names on top of the built-in globals.

## What the rule cannot see

- `jest.spyOn` aliased through a local variable or wrapper helper.
- DOM-method stubs installed via `Object.defineProperty(el,
'dispatchEvent', ...)` or assignment - only `spyOn` is covered.
- Methods outside the configured set (e.g. `getBoundingClientRect`)
  unless added to `methods`.
