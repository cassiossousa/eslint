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
//   3. jest.spyOn/jest.replaceProperty and .mock* stub-method calls
//      (.mockReturnValue*, .mockResolvedValue*, .mockRejectedValue*,
//      .mockImplementation* and their Once variants) whose target
//      resolves through ESLint scope to an import from an internal
//      specifier - spying or stubbing an internal export is the same
//      theater as mocking the module. Local jest.fn() doubles, boundary
//      globals (window, globalThis, browser), and imports from allowed
//      or external packages pass.
//
// Non-literal module specifiers (variables, templates with expressions)
// cannot be resolved statically and are ignored.
//
// Options: `mockNamespaces` (default ['jest'] - add 'vi' for Vitest),
// `bannedModules` (regex sources replacing the default list),
// `allow` (specifier prefixes exempt from every check), `maxModuleMocks`
// (default 3).

import type { Rule, Scope } from 'eslint';

import { resolveSingleDefInit } from '../condition-dispatch';

type AstNode = Rule.Node;

const DEFAULT_MOCK_NAMESPACES = ['jest'];
const DEFAULT_BANNED_MODULES = ['^@career-hub/', '^@/'];
const DEFAULT_MAX_MODULE_MOCKS = 3;
const MODULE_MOCK_METHODS = new Set(['mock', 'doMock', 'unstable_mockModule']);
const DOUBLE_METHODS = new Set(['spyOn', 'replaceProperty']);
const STUB_METHODS = new Set([
  'mockReturnValue',
  'mockReturnValueOnce',
  'mockResolvedValue',
  'mockResolvedValueOnce',
  'mockRejectedValue',
  'mockRejectedValueOnce',
  'mockImplementation',
  'mockImplementationOnce',
]);
const MAX_ALIAS_DEPTH = 4;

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

// Expression wrappers that hide an inner node without changing what it
// resolves to - await carries `.argument`, the rest `.expression`.
const UNWRAP_TYPES = new Set([
  'AwaitExpression',
  'TSAsExpression',
  'TSTypeAssertion',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'ChainExpression',
]);

// `import('x')` possibly wrapped in await/TS expressions -> 'x'.
// `const m = await import('./mod')` binds the module namespace, so the
// dynamic-import specifier is the import source for alias tracing.
function dynamicImportSpecifier(node: AstNode): string | null {
  let current: AstNode | undefined = node;
  for (
    let depth = 0;
    depth < MAX_ALIAS_DEPTH && current !== undefined;
    depth += 1
  ) {
    const type = (current as { type: string }).type;
    if (UNWRAP_TYPES.has(type)) {
      // AwaitExpression carries `.argument`; the rest carry `.expression`.
      current = (
        current as unknown as { expression?: AstNode; argument?: AstNode }
      )[type === 'AwaitExpression' ? 'argument' : 'expression'] as AstNode;
      continue;
    }
    // Modern parsers emit ImportExpression { source }; older shapes use
    // CallExpression with an Import callee. Both carry the specifier.
    if (current.type === 'ImportExpression') {
      const source = (current as unknown as { source?: AstNode }).source;
      if (isStringLiteral(source)) return source.value;
      return templateStringValue(source);
    }
    const calleeType = (current as unknown as { callee?: { type?: string } })
      .callee?.type;
    if (current.type === 'CallExpression' && calleeType === 'Import') {
      const args = (current as unknown as { arguments?: AstNode[] }).arguments;
      const first = Array.isArray(args) ? args[0] : undefined;
      if (isStringLiteral(first)) return first.value;
      return templateStringValue(first);
    }
    return null;
  }
  return null;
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
      internalDouble:
        'jest.{{method}} on "{{module}}" fakes an internal module export - exercise the real module and mock at a real boundary (MSW, fetch, browser API) instead.',
      internalStubbing:
        '"{{method}}" on "{{module}}" fakes an internal module export - test the real behavior or stub the boundary (fetch, browser API) instead.',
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
      const parts = memberCallParts(node);
      if (parts === null || parts.object.type !== 'Identifier') return false;
      return (
        namespaces.has((parts.object as { name: string }).name) &&
        MODULE_MOCK_METHODS.has(parts.property)
      );
    }

    function isInternalSpecifier(specifier: string): boolean {
      return (
        (isRelativeSpecifier(specifier) ||
          banned.some((pattern) => pattern.test(specifier))) &&
        !allow.some((prefix) => specifier.startsWith(prefix))
      );
    }

    interface MemberCallParts {
      object: AstNode;
      property: string;
      args: AstNode[];
    }

    // Parts of `recv.prop(...)` when the callee is a non-computed
    // member expression; null for anything else.
    function memberCallParts(node: AstNode): MemberCallParts | null {
      if (node.type !== 'CallExpression') return null;
      const call = node as unknown as {
        callee?: AstNode;
        arguments?: AstNode[];
      };
      const callee = call.callee;
      if (
        callee === undefined ||
        callee.type !== 'MemberExpression' ||
        (callee as { computed?: boolean }).computed === true
      ) {
        return null;
      }
      const object = (callee as unknown as { object?: AstNode }).object;
      const property = (callee as unknown as { property?: AstNode }).property;
      if (object === undefined || property?.type !== 'Identifier') {
        return null;
      }
      const args = call.arguments;
      if (!Array.isArray(args)) return null;
      return {
        object,
        property: (property as { name: string }).name,
        args: args as AstNode[],
      };
    }

    // `jest.mocked(x)` / `vi.mocked(x)` single-argument call -> x.
    function mockedCallArgument(parts: MemberCallParts | null): AstNode | null {
      if (parts === null || parts.property !== 'mocked') return null;
      if (parts.object.type !== 'Identifier') return null;
      if (!namespaces.has((parts.object as { name: string }).name)) {
        return null;
      }
      if (parts.args.length !== 1) return null;
      return parts.args[0] ?? null;
    }

    // Unwrap TS casts/satisfies/non-null, await, ChainExpression,
    // member-expression roots, and jest.mocked(x) down to the underlying
    // identifier, depth-bounded.
    function unwrapToIdentifier(node: AstNode): AstNode | null {
      let current = node;
      for (let depth = 0; depth < MAX_ALIAS_DEPTH; depth += 1) {
        // Node.type is a closed ESTree union; TS-only wrappers are
        // compared through a widened string so the switch stays total.
        switch ((current as { type: string }).type) {
          case 'TSAsExpression':
          case 'TSTypeAssertion':
          case 'TSSatisfiesExpression':
          case 'TSNonNullExpression':
          case 'ChainExpression':
            current = (current as unknown as { expression: AstNode })
              .expression;
            break;
          // AwaitExpression carries `.argument`, not `.expression`.
          case 'AwaitExpression':
            current = (current as unknown as { argument: AstNode }).argument;
            break;
          case 'MemberExpression':
            current = (current as unknown as { object: AstNode }).object;
            break;
          case 'CallExpression': {
            const parts = memberCallParts(current);
            const mockedArg = mockedCallArgument(parts);
            if (mockedArg === null) return null;
            current = mockedArg;
            break;
          }
          default:
            return current.type === 'Identifier' ? current : null;
        }
      }
      return current.type === 'Identifier' ? current : null;
    }

    // Resolve an identifier to its import specifier through the scope
    // chain, following single-assignment variable aliases (const m = x).
    function importSourceOf(
      ident: AstNode,
      scope: Scope.Scope,
      depth: number,
    ): string | null {
      if (depth > MAX_ALIAS_DEPTH || ident.type !== 'Identifier') return null;
      const name = (ident as { name: string }).name;
      let currentScope: Scope.Scope | null = scope;
      while (currentScope !== null) {
        const variable = currentScope.variables.find((v) => v.name === name);
        if (variable !== undefined) {
          const def = variable.defs[0] as
            | {
                type?: string;
                parent?: { importKind?: string; source?: { value?: unknown } };
                node?: AstNode;
              }
            | undefined;
          if (def === undefined) return null;
          if (def.type === 'ImportBinding') {
            const decl = def.parent;
            if (decl === undefined || decl.importKind === 'type') return null;
            const source = decl.source?.value;
            return typeof source === 'string' ? source : null;
          }
          if (def.type === 'Variable') {
            const init = resolveSingleDefInit(ident, currentScope);
            if (init === null || init === undefined) return null;
            const dynamicSpecifier = dynamicImportSpecifier(init);
            if (dynamicSpecifier !== null) return dynamicSpecifier;
            const inner = unwrapToIdentifier(init);
            if (inner === null || inner === ident) return null;
            return importSourceOf(inner, currentScope, depth + 1);
          }
          return null;
        }
        currentScope = currentScope.upper;
      }
      return null;
    }

    // Source specifier when `expr` bottoms out at an internal import.
    function internalSourceOf(
      expr: AstNode,
      scope: Scope.Scope,
    ): string | null {
      const ident = unwrapToIdentifier(expr);
      if (ident === null) return null;
      const source = importSourceOf(ident, scope, 0);
      return source !== null && isInternalSpecifier(source) ? source : null;
    }

    function namespaceCallMethod(
      node: AstNode,
      methods: Set<string>,
    ): string | null {
      const parts = memberCallParts(node);
      if (parts === null) return null;
      if (parts.object.type !== 'Identifier') return null;
      if (!namespaces.has((parts.object as { name: string }).name)) {
        return null;
      }
      return methods.has(parts.property) ? parts.property : null;
    }

    function stubMethodOf(node: AstNode): {
      object: AstNode;
      method: string;
    } | null {
      const parts = memberCallParts(node);
      if (parts === null || !STUB_METHODS.has(parts.property)) return null;
      return { object: parts.object, method: parts.property };
    }

    return {
      CallExpression(node) {
        if (isModuleMockCall(node)) {
          moduleMockCount += 1;
          lastMockNode = node;

          const specifier = specifierOf(node);
          if (specifier === null) return;
          if (allow.some((prefix) => specifier.startsWith(prefix))) return;

          if (isInternalSpecifier(specifier)) {
            context.report({
              node,
              messageId: 'internalModuleMock',
              data: { module: specifier },
            });
          }
          return;
        }

        const scope = context.sourceCode.getScope(node);

        // jest.spyOn(internal, 'm') / jest.replaceProperty(internal, ...)
        const doubleMethod = namespaceCallMethod(node, DOUBLE_METHODS);
        if (doubleMethod !== null) {
          const parts = memberCallParts(node);
          const target =
            parts !== null && parts.args.length > 0 ? parts.args[0] : undefined;
          if (target !== undefined) {
            const source = internalSourceOf(target, scope);
            if (source !== null) {
              context.report({
                node,
                messageId: 'internalDouble',
                data: { method: doubleMethod, module: source },
              });
            }
          }
        }

        // internalExport.mockResolvedValueOnce(...) and friends
        const stubCall = stubMethodOf(node);
        if (stubCall !== null) {
          const source = internalSourceOf(stubCall.object, scope);
          if (source !== null) {
            context.report({
              node: stubCall.object,
              messageId: 'internalStubbing',
              data: { method: stubCall.method, module: source },
            });
          }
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
