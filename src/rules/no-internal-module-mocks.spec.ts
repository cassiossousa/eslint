import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-internal-module-mocks';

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

ruleTester.run('no-internal-module-mocks', rule, {
  valid: [
    // Boundary mocks: node_modules packages are not internal modules.
    `jest.mock('wxt/browser');`,
    `jest.mock('@playwright/test');`,
    `jest.mock('node:fs');`,
    // Non-mock jest APIs are untouched.
    `jest.spyOn(api, 'fetch');`,
    `jest.fn();`,
    `jest.requireActual('./real-module');`,
    // Allowed prefixes exempt the module entirely.
    {
      code: `jest.mock('./polyfill');`,
      options: [{ allow: ['./polyfill'] }],
    },
    // Non-literal module specifiers cannot be resolved - ignored.
    `jest.mock(moduleName);`,
    `jest.mock(\`./\${name}\`);`,
    // At the ceiling (internal mocks would also trip the module ban, so
    // boundary packages are used here).
    `jest.mock('wxt/browser'); jest.mock('@playwright/test'); jest.mock('node:fs');`,
    {
      code: `jest.mock('wxt/browser'); jest.mock('wxt/browser'); jest.mock('wxt/browser'); jest.mock('wxt/browser');`,
      options: [{ maxModuleMocks: 4 }],
    },
    // Custom namespace.
    {
      code: `vi.mock('wxt/browser');`,
      options: [{ mockNamespaces: ['vi'] }],
    },
    // spyOn/stub methods on boundary and external imports pass.
    `import { browser } from 'wxt/browser';\njest.spyOn(browser.storage.local, 'get');`,
    `import * as wxtBrowser from 'wxt/browser';\njest.spyOn(wxtBrowser, 'browser');`,
    `import { readFile } from 'node:fs';\njest.mocked(readFile).mockResolvedValue('x');`,
    // spyOn on unresolved globals and local doubles is not an internal mock.
    `jest.spyOn(window, 'close');`,
    `const d = jest.fn();\nd.mockReturnValue(1);\nd.mockResolvedValueOnce(2);`,
    `function f(m) { m.mockImplementation(() => 1); }`,
    `getMock().mockReturnValue(1);`,
    // Allowed internal specifier exempts spy/stub too.
    {
      code: `import { x } from './polyfill';\njest.spyOn(x, 'y');`,
      options: [{ allow: ['./polyfill'] }],
    },
  ],
  invalid: [
    {
      code: `jest.mock('./useJobs');`,
      errors: [
        { messageId: 'internalModuleMock', data: { module: './useJobs' } },
      ],
    },
    {
      code: `jest.mock('../services/api');`,
      errors: [
        {
          messageId: 'internalModuleMock',
          data: { module: '../services/api' },
        },
      ],
    },
    {
      // Workspace-scoped package specifiers are internal too.
      code: `jest.mock('@career-hub/ui/components/Button');`,
      errors: [
        {
          messageId: 'internalModuleMock',
          data: { module: '@career-hub/ui/components/Button' },
        },
      ],
    },
    {
      // Path-alias imports resolve inside the repo.
      code: `jest.mock('@/services/api');`,
      errors: [
        { messageId: 'internalModuleMock', data: { module: '@/services/api' } },
      ],
    },
    {
      code: `jest.doMock('./store');`,
      errors: [
        { messageId: 'internalModuleMock', data: { module: './store' } },
      ],
    },
    {
      code: `jest.unstable_mockModule('./esm-store', () => ({}));`,
      errors: [
        {
          messageId: 'internalModuleMock',
          data: { module: './esm-store' },
        },
      ],
    },
    {
      // Factory form still counts - the module is mocked either way.
      code: `jest.mock('../../services/portfolio/siteData', () => ({}));`,
      errors: [
        {
          messageId: 'internalModuleMock',
          data: { module: '../../services/portfolio/siteData' },
        },
      ],
    },
    {
      // Ceiling: 4 module mocks exceeds the default max of 3.
      code: `jest.mock('wxt/browser'); jest.mock('wxt/browser'); jest.mock('wxt/browser'); jest.mock('wxt/browser');`,
      errors: [
        {
          messageId: 'tooManyModuleMocks',
          data: { count: '4', max: '3' },
        },
      ],
    },
    {
      // Internal mocks count toward the ceiling too.
      code: `jest.mock('./a'); jest.mock('./b'); jest.mock('wxt/browser'); jest.mock('wxt/browser');`,
      errors: [
        { messageId: 'internalModuleMock' },
        { messageId: 'internalModuleMock' },
        {
          messageId: 'tooManyModuleMocks',
          data: { count: '4', max: '3' },
        },
      ],
    },
    {
      // Custom bannedModules regex.
      code: `jest.mock('~/internal/thing');`,
      options: [{ bannedModules: ['^~/'] }],
      errors: [
        {
          messageId: 'internalModuleMock',
          data: { module: '~/internal/thing' },
        },
      ],
    },
    {
      // Custom namespace picks up vi.* calls.
      code: `vi.mock('./store');`,
      options: [{ mockNamespaces: ['vi'] }],
      errors: [
        { messageId: 'internalModuleMock', data: { module: './store' } },
      ],
    },
    // spyOn on an internal module namespace.
    {
      code: `import * as actions from './actions';\njest.spyOn(actions, 'fillField');`,
      errors: [
        {
          messageId: 'internalDouble',
          data: { method: 'spyOn', module: './actions' },
        },
      ],
    },
    // spyOn on a member of an internal namespace import.
    {
      code: `import * as api from '../api/client';\njest.spyOn(api.client, 'get');`,
      errors: [
        {
          messageId: 'internalDouble',
          data: { method: 'spyOn', module: '../api/client' },
        },
      ],
    },
    // Stub methods on internal imports.
    {
      code: `import { fillField } from './actions';\nfillField.mockResolvedValue('failed');`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockResolvedValue', module: './actions' },
        },
      ],
    },
    {
      // Aliased import specifier still resolves to the internal module.
      code: `import { fillField as ff } from './actions';\nff.mockResolvedValueOnce('x');`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockResolvedValueOnce', module: './actions' },
        },
      ],
    },
    {
      // Local alias of an internal export is traced through the declarator.
      code: `import * as actions from './actions';\nconst m = actions.fillField;\nm.mockImplementation(() => 'x');`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockImplementation', module: './actions' },
        },
      ],
    },
    {
      // jest.mocked() wrapper does not hide the internal import.
      code: `import { fn } from './mod';\njest.mocked(fn).mockRejectedValue(new Error('x'));`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockRejectedValue', module: './mod' },
        },
      ],
    },
    {
      // Workspace-package imports are internal for spy/stub too.
      code: `import { api } from '@career-hub/ui';\napi.get.mockReturnValue(1);`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockReturnValue', module: '@career-hub/ui' },
        },
      ],
    },
    {
      code: `import * as store from './store';\njest.replaceProperty(store, 'value', 1);`,
      errors: [
        {
          messageId: 'internalDouble',
          data: { method: 'replaceProperty', module: './store' },
        },
      ],
    },
    {
      // vi namespace picks up spyOn when configured.
      code: `import * as a from './a';\nvi.spyOn(a, 'f');`,
      options: [{ mockNamespaces: ['vi'] }],
      errors: [
        {
          messageId: 'internalDouble',
          data: { method: 'spyOn', module: './a' },
        },
      ],
    },
  ],
});

ruleTesterTs.run('no-internal-module-mocks (ts)', rule, {
  valid: [
    // Type-only imports cannot be spied or stubbed at runtime.
    `import type * as types from './types';\njest.spyOn(types, 'anything');`,
    // Dynamic import of an external package is not internal.
    `const m = await import('wxt/browser');\nm.browser.mockReturnValue(1);`,
  ],
  invalid: [
    {
      // TS `as` cast alias - the answers.spec.ts pattern.
      code: `import * as fieldActions from './actions';\nconst fillFieldMock = fieldActions.fillField as jest.MockedFunction<typeof fieldActions.fillField>;\nfillFieldMock.mockResolvedValueOnce('failed');`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockResolvedValueOnce', module: './actions' },
        },
      ],
    },
    {
      // satisfies/as expression on the stub receiver.
      code: `import { fn } from './mod';\n(fn as jest.Mock).mockReturnValue(1);`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockReturnValue', module: './mod' },
        },
      ],
    },
    {
      // Non-null assertion on the stub receiver.
      code: `import { fn } from './mod';\n(fn!).mockReturnValue(1);`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockReturnValue', module: './mod' },
        },
      ],
    },
    {
      // satisfies alias of an internal export is traced through.
      code: `import * as a from './a';\nconst m = a.f satisfies jest.Mock;\nm.mockReturnValue(1);`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockReturnValue', module: './a' },
        },
      ],
    },
    {
      // Dynamic-import alias: `const m = await import('./mod')` binds the
      // module namespace - stubbing its exports is internal mocking.
      code: `const m = await import('./mod');\nm.fn.mockReturnValue(1);`,
      errors: [
        {
          messageId: 'internalStubbing',
          data: { method: 'mockReturnValue', module: './mod' },
        },
      ],
    },
  ],
});
