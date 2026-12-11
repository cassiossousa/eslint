# no-internal-module-mocks

Forbid `jest.mock`/`jest.doMock`/`jest.unstable_mockModule` on internal
modules, and cap module mocks per spec file.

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

## What is not reported

- `jest.spyOn` and `jest.fn` - object spies and callback spies are
  legitimate tools, not module replacement.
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
in `configs.recommended`.

## Fails (error)

```ts
jest.mock('../../services/portfolio/siteData');
jest.mock('./useJobs');
jest.mock('@career-hub/ui/components/Button'); // workspace package
jest.mock('@/services/api'); // path alias
jest.doMock('./store');
jest.unstable_mockModule('./esm-store', () => ({}));

// 4 module mocks in one file exceeds the default ceiling of 3
jest.mock('wxt/browser');
jest.mock('wxt/browser');
jest.mock('wxt/browser');
jest.mock('wxt/browser');
```

## Passes

```ts
jest.mock('wxt/browser'); // node_modules boundary
jest.spyOn(api, 'fetch'); // object spy, not a module mock
jest.fn(); // callback spy
jest.mock(moduleName); // non-literal - unresolvable
jest.requireActual('./real-module');
```

## Notes

- The ceiling counts **all** module-mock calls, including allowed
  boundary mocks - `allow` exempts the internal-module report, not the
  count.
- `jest.mock` calls inside `jest.isolateModules` or factory callbacks
  are still `CallExpression`s and are inspected normally.
- Migrating a flagged spec usually means one of: stub the network
  boundary the module talks to (MSW/`fetch`), use the committed
  fallback/fixture the module already supports, or render the real
  module and assert on its output.
