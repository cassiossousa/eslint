// Bans stubbing fetch directly in spec files. `global.fetch = jest.fn()`
// or `jest.spyOn(globalThis, 'fetch')` lets each spec invent its own
// unmatched-URL behavior - permissive stubs silently fall through to
// snapshot/default paths and leak mock state across tests. Fetch
// stubbing belongs in a testkit helper (non-spec file) that owns
// unmatched-route rejection and per-test reset by construction; this
// rule is scoped to *.spec.* / *.test.* files in `recommended`, so the
// helpers themselves are exempt.
//
// Reported:
//   1. Assignment to global.fetch / globalThis.fetch / window.fetch /
//      self.fetch.
//   2. jest.spyOn/vi.spyOn(<fetch global>, 'fetch') and
//      jest.replaceProperty(<fetch global>, 'fetch', ...).
//   3. jest.stubGlobal('fetch', ...) / vi.stubGlobal('fetch', ...).
//
// Options: `mockNamespaces` (default ['jest'] - add 'vi' for Vitest),
// `fetchGlobals` (default ['global', 'globalThis', 'window', 'self']).

import type { Rule } from 'eslint';

type AstNode = Rule.Node;

const DEFAULT_MOCK_NAMESPACES = ['jest'];
const DEFAULT_FETCH_GLOBALS = ['global', 'globalThis', 'window', 'self'];
const MAX_UNWRAP_DEPTH = 4;

interface Options {
  mockNamespaces?: string[];
  fetchGlobals?: string[];
}

// Unwrap member-expression roots and TS/chain/await wrappers down to
// the underlying identifier (`globalThis.fetch` -> `globalThis`).
function unwrapToIdentifier(node: AstNode): AstNode | null {
  let current = node;
  for (let depth = 0; depth < MAX_UNWRAP_DEPTH; depth += 1) {
    // Node.type is a closed ESTree union; TS-only wrappers are compared
    // through a widened string so the switch stays total.
    switch ((current as { type: string }).type) {
      case 'TSAsExpression':
      case 'TSTypeAssertion':
      case 'TSSatisfiesExpression':
      case 'TSNonNullExpression':
      case 'ChainExpression':
        current = (current as unknown as { expression: AstNode }).expression;
        break;
      // AwaitExpression carries `.argument`, not `.expression`.
      case 'AwaitExpression':
        current = (current as unknown as { argument: AstNode }).argument;
        break;
      case 'MemberExpression':
        current = (current as unknown as { object: AstNode }).object;
        break;
      default:
        return current.type === 'Identifier' ? current : null;
    }
  }
  return current.type === 'Identifier' ? current : null;
}

function isFetchGlobal(node: AstNode, fetchGlobals: Set<string>): boolean {
  const ident = unwrapToIdentifier(node);
  return ident !== null && fetchGlobals.has((ident as { name: string }).name);
}

// The fetch key arrives as an Identifier (`obj.fetch`) or a string
// Literal (`spyOn(g, 'fetch')`, `g['fetch']`).
function isFetchKey(node: AstNode): boolean {
  if (node.type === 'Identifier') {
    return (node as { name: string }).name === 'fetch';
  }
  return stringLiteralValue(node) === 'fetch';
}

function stringLiteralValue(node: AstNode | undefined): string | null {
  if (
    node !== undefined &&
    node.type === 'Literal' &&
    typeof (node as { value?: unknown }).value === 'string'
  ) {
    return (node as { value: string }).value;
  }
  return null;
}

interface MemberCallParts {
  objectName: string;
  property: string;
  args: AstNode[];
}

// Parts of `ns.prop(...)` when the callee object is a plain identifier;
// null for anything else.
function namespaceCallParts(node: AstNode): MemberCallParts | null {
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
  const args = call.arguments;
  if (
    object?.type !== 'Identifier' ||
    property?.type !== 'Identifier' ||
    !Array.isArray(args)
  ) {
    return null;
  }
  return {
    objectName: (object as { name: string }).name,
    property: (property as { name: string }).name,
    args: args as AstNode[],
  };
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Forbid direct fetch stubbing in spec files (global.fetch assignment, spyOn/stubGlobal on fetch) - route through a testkit helper that rejects unmatched URLs and resets per test.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          mockNamespaces: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Object names whose .spyOn/.replaceProperty/.stubGlobal calls are checked.',
          },
          fetchGlobals: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Global object names whose .fetch assignment or spy target counts as a fetch stub.',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    messages: {
      directFetchAssignment:
        'Direct assignment to {{global}}.fetch in a spec - stub fetch through a testkit helper that rejects unmatched URLs and resets per test.',
      directFetchStub:
        'jest.{{method}} stubs fetch directly in a spec - stub fetch through a testkit helper that rejects unmatched URLs and resets per test.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const namespaces = new Set(
      options.mockNamespaces ?? DEFAULT_MOCK_NAMESPACES,
    );
    const fetchGlobals = new Set(options.fetchGlobals ?? DEFAULT_FETCH_GLOBALS);

    // jest.spyOn(globalThis, 'fetch') / jest.replaceProperty(window, 'fetch', x)
    function isFetchDoubleCall(node: AstNode): {
      method: string;
      globalName: string;
    } | null {
      const parts = namespaceCallParts(node);
      if (parts === null || !namespaces.has(parts.objectName)) return null;
      if (parts.property !== 'spyOn' && parts.property !== 'replaceProperty') {
        return null;
      }
      const target = parts.args[0];
      const key = parts.args[1];
      if (target === undefined || key === undefined) return null;
      if (!isFetchGlobal(target, fetchGlobals) || !isFetchKey(key)) {
        return null;
      }
      const ident = unwrapToIdentifier(target) as { name: string };
      return { method: parts.property, globalName: ident.name };
    }

    // jest.stubGlobal('fetch', ...) / vi.stubGlobal('fetch', ...)
    function isStubGlobalFetch(node: AstNode): string | null {
      const parts = namespaceCallParts(node);
      if (parts === null || !namespaces.has(parts.objectName)) return null;
      if (parts.property !== 'stubGlobal') return null;
      const name = stringLiteralValue(parts.args[0]);
      return name === 'fetch' ? 'stubGlobal' : null;
    }

    return {
      CallExpression(node) {
        const doubleCall = isFetchDoubleCall(node);
        if (doubleCall !== null) {
          context.report({
            node,
            messageId: 'directFetchStub',
            data: { method: doubleCall.method },
          });
          return;
        }
        const stubGlobal = isStubGlobalFetch(node);
        if (stubGlobal !== null) {
          context.report({
            node,
            messageId: 'directFetchStub',
            data: { method: stubGlobal },
          });
        }
      },
      AssignmentExpression(node) {
        const left = (node as unknown as { left?: AstNode }).left;
        if (left === undefined || left.type !== 'MemberExpression') return;
        const object = (left as unknown as { object?: AstNode }).object;
        const property = (left as unknown as { property?: AstNode }).property;
        if (object === undefined || property === undefined) return;
        if (!isFetchGlobal(object, fetchGlobals) || !isFetchKey(property)) {
          return;
        }
        const ident = unwrapToIdentifier(object) as { name: string };
        context.report({
          node,
          messageId: 'directFetchAssignment',
          data: { global: ident.name },
        });
      },
    };
  },
};

export default rule;
