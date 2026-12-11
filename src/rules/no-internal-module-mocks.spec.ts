import { RuleTester } from 'eslint';
import rule from './no-internal-module-mocks';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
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
  ],
});
