# no-internal-module-mocks

Forbid `jest.mock`/`jest.doMock`/`jest.unstable_mockModule` on internal
modules, cap module mocks per spec file, and ban spy/stub calls that
fake internal module exports.

Mocking a sibling module or hook replaces the real code with a fake -
the test then verifies its own mocks instead of behavior. The classic
generated-test smell is `jest.mock('../useJobs')` plus
`expect(mockUseJobs).toHaveBeenCalled()`: every assertion passes
because the mock was configured to pass. HTTP and platform behavior
belongs at real boundaries (MSW handlers, `fetch` stubs, browser API
doubles); internal modules should render and run for real so the test
exercises the actual composition.

## What is reported

1. **Internal module mocks** - `jest.mock`/`jest.doMock`/
   `jest.unstable_mockModule` whose first argument is a string literal
   that is:
   - relative (`./...`, `../...`), or
   - matched by a `bannedModules` regex (default: `^@career-hub/`
     workspace packages and `^@/` path aliases),

   and not covered by an `allow` prefix.

2. **Mock ceiling** - more than `maxModuleMocks` (default `3`)
   module-mock calls in a single file, reported on the last mock call.
   A spec that mocks half the world is testing the mock graph.

3. **Internal doubles** - `jest.spyOn`/`jest.replaceProperty` and
   `.mock*` stub-method calls whose target resolves through ESLint
   scope to an import from an internal specifier (same relative /
   `bannedModules` / `allow` rules as module mocks). Spying or
   stubbing `fillField` imported from `./actions` is the same theater
   as `jest.mock('./actions')` - the export's real behavior never
   runs. Detection unwraps TS casts (`as jest.MockedFunction<...>`),
   `satisfies`, non-null `!`, `await`, `jest.mocked(x)`,
   member-expression roots, and single-assignment local aliases
   (`const m = mod.fn`), including dynamic-import bindings
   (`const m = await import('./mod')`).

## What is not reported

- `jest.spyOn`/`jest.replaceProperty` and `.mock*` stub methods whose
  target does **not** resolve to an internal import: boundary globals
  (`window`, `globalThis`, `document`), external packages
  (`wxt/browser`, `node:fs`), unresolved identifiers, function
  parameters (injected doubles), and local `jest.fn()` results.
- `jest.fn` and other callback spies.
- `jest.requireActual`, `jest.requireMock`, `jest.unmock`,
  `jest.isolateModules` - different APIs.
- Non-literal specifiers (variables, template literals with
  expressions) - cannot be resolved statically.
- Boundary modules: anything in `node_modules` (`wxt/browser`,
  `@playwright/test`, `chrome.*`-style packages) unless it matches
  `bannedModules`.
- Calls on namespaces outside `mockNamespaces`.

## Options

```jsonc
// eslint.config.ts
'@cassioss/no-internal-module-mocks': [
  'error',
  {
    mockNamespaces: ['jest', 'vi'], // add 'vi' for Vitest repos
    bannedModules: ['^@acme/', '^~/'], // replaces the default list
    allow: ['wxt/browser', './polyfill'], // specifier prefixes exempt
    maxModuleMocks: 5,
  },
]
```

- `mockNamespaces` - object names whose `.mock`/`.doMock`/
  `.unstable_mockModule` calls count. Default `['jest']`.
- `bannedModules` - regex sources for banned specifiers **in addition
  to the always-banned relative paths**. Replaces the default
  `['^@career-hub/', '^@/']`.
- `allow` - specifier prefixes exempt from every check (internal ban
  and ceiling still count the call toward `maxModuleMocks`).
- `maxModuleMocks` - per-file ceiling, default `3`.

The rule ships enabled at `error` for `**/*.spec.*` and `**/*.test.*`
in `configs.recommended`, exempted `off` for `**/e2e/**` and
`**/*.e2e.*` by the built-in e2e block.

## Fails (error)

```ts
jest.mock('../../services/portfolio/siteData');
jest.mock('./useJobs');
jest.mock('@career-hub/ui/components/Button'); // workspace package
jest.mock('@/services/api'); // path alias
jest.doMock('./store');
jest.unstable_mockModule('./esm-store', () => ({}));

// Internal doubles - same theater, different API
import * as actions from './actions';
jest.spyOn(actions, 'fillField');
import { fillField } from './actions';
fillField.mockResolvedValueOnce('failed');
const m = actions.fillField as jest.MockedFunction<typeof actions.fillField>;
m.mockImplementation(() => 'x');

// 4 module mocks in one file exceeds the default ceiling of 3
jest.mock('wxt/browser');
jest.mock('wxt/browser');
jest.mock('wxt/browser');
jest.mock('wxt/browser');
```

## Passes

```ts
jest.mock('wxt/browser'); // node_modules boundary
jest.spyOn(window, 'close'); // global, not an internal import
jest.spyOn(browser.storage.local, 'get'); // wxt/browser is external
const d = jest.fn();
d.mockReturnValue(1); // local double
jest.mock(moduleName); // non-literal - unresolvable
jest.requireActual('./real-module');
```

## Notes

- The ceiling counts **all** module-mock calls, including allowed
  boundary mocks - `allow` exempts the internal-module report, not the
  count.
- `jest.mock` calls inside `jest.isolateModules` or factory callbacks
  are still `CallExpression`s and are inspected normally.
- Internal-double detection is scope-based: it resolves the receiver
  to an `ImportBinding` through the scope chain (following
  single-assignment aliases up to 4 hops). Reassigned or multiply
  declared bindings, computed member roots it cannot unwrap, and
  stubs hidden behind function calls (`getMock().mockReturnValue()`)
  are not resolved and pass.
- Type-only imports (`import type`) are exempt - they have no runtime
  binding to fake.
- Migrating a flagged spec usually means one of: stub the network
  boundary the module talks to (MSW/`fetch`), use the committed
  fallback/fixture the module already supports, or render the real
  module and assert on its output.
