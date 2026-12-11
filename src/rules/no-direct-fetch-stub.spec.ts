import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-direct-fetch-stub';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

const ruleTesterTs = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
});

ruleTester.run('no-direct-fetch-stub', rule, {
  valid: [
    // Stubbing non-fetch globals is fine.
    `jest.spyOn(window, 'close');`,
    `jest.spyOn(globalThis, 'setTimeout');`,
    `global.navigator = {};
     window.location = 'x';`,
    // Stub helpers living outside spec files assign fetch freely - the
    // rule only sees spec globs via `recommended`, but even here a
    // namespaced helper call is not a direct stub.
    `installFetchStub({ '/api/': payload });`,
    `fetchMock.mockImplementation((input) => Promise.resolve(res));`,
    // fetch spy through a non-global receiver is not a global stub.
    `jest.spyOn(apiClient, 'fetch');`,
    `client.fetch.mockResolvedValue(res);`,
    // spyOn with a non-fetch property key.
    `jest.spyOn(globalThis, 'fetchMock');`,
    // stubGlobal on other names.
    `jest.stubGlobal('ResizeObserver', class {});`,
    // vi namespace is not checked unless configured.
    `vi.stubGlobal('fetch', jest.fn());`,
    {
      code: `jest.spyOn(self, 'fetch');`,
      options: [{ fetchGlobals: ['global', 'globalThis'] }],
    },
  ],
  invalid: [
    {
      code: `global.fetch = jest.fn();`,
      errors: [
        {
          messageId: 'directFetchAssignment',
          data: { global: 'global' },
        },
      ],
    },
    {
      code: `globalThis.fetch = fetchMock;`,
      errors: [
        {
          messageId: 'directFetchAssignment',
          data: { global: 'globalThis' },
        },
      ],
    },
    {
      code: `window.fetch = jest.fn();`,
      errors: [
        {
          messageId: 'directFetchAssignment',
          data: { global: 'window' },
        },
      ],
    },
    {
      code: `self.fetch = jest.fn();`,
      errors: [
        {
          messageId: 'directFetchAssignment',
          data: { global: 'self' },
        },
      ],
    },
    {
      code: `jest.spyOn(globalThis, 'fetch').mockResolvedValue(res);`,
      errors: [{ messageId: 'directFetchStub', data: { method: 'spyOn' } }],
    },
    {
      code: `jest.spyOn(window, 'fetch');`,
      errors: [{ messageId: 'directFetchStub', data: { method: 'spyOn' } }],
    },
    {
      code: `jest.replaceProperty(globalThis, 'fetch', fakeFetch);`,
      errors: [
        { messageId: 'directFetchStub', data: { method: 'replaceProperty' } },
      ],
    },
    {
      code: `jest.stubGlobal('fetch', jest.fn());`,
      errors: [
        { messageId: 'directFetchStub', data: { method: 'stubGlobal' } },
      ],
    },
    {
      // Computed member access on a fetch global still counts.
      code: `globalThis['fetch'] = jest.fn();`,
      errors: [
        {
          messageId: 'directFetchAssignment',
          data: { global: 'globalThis' },
        },
      ],
    },
    {
      code: `vi.spyOn(globalThis, 'fetch');`,
      options: [{ mockNamespaces: ['vi'] }],
      errors: [{ messageId: 'directFetchStub', data: { method: 'spyOn' } }],
    },
  ],
});

ruleTesterTs.run('no-direct-fetch-stub (ts)', rule, {
  valid: [],
  invalid: [
    {
      // TS cast on the global does not hide the assignment.
      code: `(globalThis as { fetch: unknown }).fetch = jest.fn();`,
      errors: [{ messageId: 'directFetchAssignment' }],
    },
    {
      // Non-null assertion on the global does not hide the assignment.
      code: `(window!).fetch = jest.fn();`,
      errors: [{ messageId: 'directFetchAssignment' }],
    },
    {
      // satisfies wrapper on the spy target does not hide it either.
      code: `jest.spyOn((globalThis satisfies object), 'fetch');`,
      errors: [{ messageId: 'directFetchStub' }],
    },
  ],
});
