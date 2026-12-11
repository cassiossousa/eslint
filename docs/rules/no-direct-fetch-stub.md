# no-direct-fetch-stub

Forbid stubbing `fetch` directly in spec files - assignments to
`global.fetch`/`globalThis.fetch`/`window.fetch`/`self.fetch`,
`jest.spyOn`/`jest.replaceProperty` on a fetch global's `'fetch'`
property, and `jest.stubGlobal('fetch', ...)`.

A hand-rolled fetch stub in each spec invents its own unmatched-URL
behavior: permissive stubs silently fall through to snapshot or default
paths (the test passes while exercising the wrong code), and mock state
leaks across tests unless every spec remembers to reset. Fetch stubbing
belongs in a **testkit helper** - a non-spec file that owns unmatched-
route rejection and per-test reset by construction, so the safe path is
the only path.

The rule ships enabled at `error` for `**/*.spec.*` and `**/*.test.*`
in `configs.recommended`, with a built-in exemption that turns it (and
the other spec-file rules) `off` for `**/e2e/**` and `**/*.e2e.*` -
Playwright specs are not Jest/RTL theater. Helpers must live outside
those globs (`src/test/`, `src/testkit/`, `tests/helpers/`) to install
the stub.

## What is reported

- `global.fetch = ...`, `globalThis.fetch = ...`, `window.fetch = ...`,
  `self.fetch = ...` (including computed `['fetch']` access and TS
  casts, `satisfies`, non-null `!`, and `await` wrappers on the global
  object).
- `jest.spyOn(<fetch global>, 'fetch')` and
  `jest.replaceProperty(<fetch global>, 'fetch', ...)`.
- `jest.stubGlobal('fetch', ...)` / `vi.stubGlobal('fetch', ...)` when
  the namespace is configured.

## What is not reported

- `jest.spyOn(window, 'close')`, `jest.spyOn(globalThis, 'setTimeout')`
  and other non-`fetch` properties.
- Stubbing `fetch` on non-global receivers (`apiClient.fetch`,
  `client.fetch`) - that is an object spy, not a global stub.
- `.mock*` calls on a `fetchMock` handle or helper return value - the
  helper owns the stub; specs configure it.
- Anything outside spec/test files - helpers assign `global.fetch`
  freely.

## Options

```jsonc
// eslint.config.ts
'@cassioss/no-direct-fetch-stub': [
  'error',
  {
    mockNamespaces: ['jest', 'vi'], // add 'vi' for Vitest repos
    fetchGlobals: ['global', 'globalThis', 'window', 'self'],
  },
]
```

- `mockNamespaces` - object names whose `.spyOn`/`.replaceProperty`/
  `.stubGlobal` calls are checked. Default `['jest']`.
- `fetchGlobals` - global object names treated as fetch hosts. Default
  `['global', 'globalThis', 'window', 'self']`.

## Fails (error)

```ts
global.fetch = jest.fn();
globalThis.fetch = fetchMock;
window.fetch = jest.fn();
jest.spyOn(globalThis, 'fetch').mockResolvedValue(res);
jest.spyOn(window, 'fetch');
jest.replaceProperty(globalThis, 'fetch', fakeFetch);
jest.stubGlobal('fetch', jest.fn());
globalThis['fetch'] = jest.fn();
```

## Passes

```ts
installFetchStub({ '/api/': payload }); // testkit helper owns the stub
fetchMock.mockImplementation((input) => Promise.resolve(res));
jest.spyOn(window, 'close'); // not fetch
jest.spyOn(apiClient, 'fetch'); // object spy, not a global stub
jest.stubGlobal('ResizeObserver', class {});
```

## Notes

- Aliased globals (`const g = globalThis; g.fetch = ...`) are not
  resolved - keep the stub in a helper instead of aliasing around the
  rule.
- The companion rule `no-internal-module-mocks` keeps module mocks and
  internal spies out of specs; this rule keeps boundary stubs honest.
  Together they push tests toward real code + real boundaries.
