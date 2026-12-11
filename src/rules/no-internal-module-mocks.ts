// Bans mocking internal modules in specs. jest.mock('./useJobs') or
// jest.mock('../../services/api') replaces the real module with a fake,
// so the test verifies its own mocks instead of behavior - the mock
// becomes the spec. HTTP/API behavior belongs at real boundaries
// (MSW handlers, fetch stubs, browser API doubles); sibling modules and
// workspace packages should render for real.
//
// Reported:
//   1. jest.mock/jest.doMock/jest.unstable_mockModule calls whose module
//      specifier is relative (./, ../), a configured bannedModules
//      pattern (default: @career-hub/ workspace packages and @/ aliases),
//      and not covered by `allow`.
//   2. More than `maxModuleMocks` module-mock calls in one file - a spec
//      that mocks half the world is testing the mock graph, not the code.
//
// jest.spyOn and jest.fn are not module mocks and never count. Non-literal
// specifiers (variables, templates with expressions) cannot be resolved
// statically and are ignored.
//
// Options: `mockNamespaces` (default ['jest'] - add 'vi' for Vitest),
// `bannedModules` (regex sources replacing the default list),
// `allow` (specifier prefixes exempt from every check), `maxModuleMocks`
// (default 3).

import type { Rule } from 'eslint';

type AstNode = Rule.Node;

const DEFAULT_MOCK_NAMESPACES = ['jest'];
const DEFAULT_BANNED_MODULES = ['^@career-hub/', '^@/'];
const DEFAULT_MAX_MODULE_MOCKS = 3;
const MODULE_MOCK_METHODS = new Set(['mock', 'doMock', 'unstable_mockModule']);

interface Options {
  mockNamespaces?: string[];
  bannedModules?: string[];
  allow?: string[];
  maxModuleMocks?: number;
}

function isStringLiteral(node: AstNode | undefined): node is AstNode & {
  value: string;
} {
  return (
    node !== undefined &&
    node.type === 'Literal' &&
    typeof (node as { value?: unknown }).value === 'string'
  );
}

function templateStringValue(node: AstNode | undefined): string | null {
  if (node === undefined || node.type !== 'TemplateLiteral') return null;
  const expressions = (node as { expressions?: unknown[] }).expressions;
  if (Array.isArray(expressions) && expressions.length > 0) return null;
  const quasis = (node as { quasis?: { value?: { cooked?: unknown } }[] })
    .quasis;
  if (!Array.isArray(quasis) || quasis.length !== 1) return null;
  const cooked = quasis[0]?.value?.cooked;
  return typeof cooked === 'string' ? cooked : null;
}

function isRelativeSpecifier(specifier: string): boolean {
  return specifier.startsWith('./') || specifier.startsWith('../');
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbid jest.mock/doMock/unstable_mockModule on internal modules (relative paths, workspace packages, path aliases) and cap module mocks per spec file - mock at real boundaries (MSW, fetch, browser APIs) instead.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          mockNamespaces: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Object names whose .mock/.doMock/.unstable_mockModule calls are module mocks.',
          },
          bannedModules: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Regex sources for additional banned module specifiers.',
          },
          allow: {
            type: 'array',
            items: { type: 'string' },
            description: 'Specifier prefixes exempt from every check.',
          },
          maxModuleMocks: {
            type: 'integer',
            minimum: 0,
            description: 'Maximum module-mock calls allowed per file.',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    messages: {
      internalModuleMock:
        'jest module mock of internal specifier "{{module}}" - render the real module and mock at a real boundary (MSW, fetch, browser API) instead.',
      tooManyModuleMocks:
        '{{count}} module mocks in one spec file (max {{max}}) - the test is verifying its own mock graph; reduce the mock surface or split the spec.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const namespaces = new Set(
      options.mockNamespaces ?? DEFAULT_MOCK_NAMESPACES,
    );
    const banned = (options.bannedModules ?? DEFAULT_BANNED_MODULES).map(
      (source) => new RegExp(source),
    );
    const allow = options.allow ?? [];
    const maxModuleMocks = options.maxModuleMocks ?? DEFAULT_MAX_MODULE_MOCKS;

    let moduleMockCount = 0;
    let lastMockNode: AstNode | null = null;

    function specifierOf(node: AstNode): string | null {
      const args = (node as { arguments?: unknown }).arguments;
      const first = Array.isArray(args)
        ? (args[0] as AstNode | undefined)
        : undefined;
      if (isStringLiteral(first)) return first.value;
      return templateStringValue(first);
    }

    function isModuleMockCall(node: AstNode): boolean {
      if (node.type !== 'CallExpression') return false;
      const callee = (node as unknown as { callee?: AstNode }).callee;
      if (callee === undefined || callee.type !== 'MemberExpression') {
        return false;
      }
      const object = (callee as unknown as { object?: AstNode }).object;
      const property = (callee as unknown as { property?: AstNode }).property;
      if (
        object === undefined ||
        object.type !== 'Identifier' ||
        !namespaces.has((object as { name: string }).name)
      ) {
        return false;
      }
      if ((callee as { computed?: boolean }).computed === true) return false;
      return (
        property !== undefined &&
        property.type === 'Identifier' &&
        MODULE_MOCK_METHODS.has((property as { name: string }).name)
      );
    }

    return {
      CallExpression(node) {
        if (!isModuleMockCall(node)) return;
        moduleMockCount += 1;
        lastMockNode = node;

        const specifier = specifierOf(node);
        if (specifier === null) return;
        if (allow.some((prefix) => specifier.startsWith(prefix))) return;

        const internal =
          isRelativeSpecifier(specifier) ||
          banned.some((pattern) => pattern.test(specifier));
        if (internal) {
          context.report({
            node,
            messageId: 'internalModuleMock',
            data: { module: specifier },
          });
        }
      },
      'Program:exit'() {
        if (moduleMockCount > maxModuleMocks && lastMockNode !== null) {
          context.report({
            node: lastMockNode,
            messageId: 'tooManyModuleMocks',
            data: {
              count: String(moduleMockCount),
              max: String(maxModuleMocks),
            },
          });
        }
      },
    };
  },
};

export default rule;
