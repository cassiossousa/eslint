// Flags jest.spyOn/vi.spyOn calls that stub low-level DOM methods on
// non-global receivers. jest.spyOn(field.element, 'dispatchEvent') or
// jest.spyOn(el, 'addEventListener') replaces the platform boundary the
// code under test actually calls - the test then verifies its own stub
// instead of the real write/event path. Fail the real boundary instead:
// a throwing value setter, an element in an invalid state, a rejected
// promise, or a boundary the production code exposes for injection.
//
// Global receivers (window, document, globalThis, self, global) are
// exempt - spying on them IS the sanctioned boundary pattern (the same
// carve-out no-direct-fetch-stub and no-internal-module-mocks use).
// Prototype targets like Element.prototype are NOT exempt: stubbing the
// prototype is the same bypass one level removed.
//
// Options: `mockNamespaces` (default ['jest'] - add 'vi' for Vitest),
// `methods` (DOM method names to flag; replaces the default list),
// `allowGlobals` (extra receiver names treated as boundaries).

import type { Rule } from 'eslint';

import {
  type AstNode,
  callParts,
  isCalleeNamed,
  memberParts,
  nodeArguments,
  propertyName,
  stringLiteral,
  unwrapExpression,
} from '../spec-ast';

const DEFAULT_MOCK_NAMESPACES = ['jest'];
const DEFAULT_DOM_METHODS = [
  'dispatchEvent',
  'addEventListener',
  'removeEventListener',
  'querySelector',
  'querySelectorAll',
];
const DEFAULT_GLOBAL_RECEIVERS = [
  'window',
  'document',
  'globalThis',
  'self',
  'global',
];

interface Options {
  mockNamespaces?: string[];
  methods?: string[];
  allowGlobals?: string[];
}

function receiverName(node: AstNode | undefined): string | null {
  const unwrapped = unwrapExpression(node);
  if (unwrapped === undefined || unwrapped.type !== 'Identifier') {
    return null;
  }
  return (unwrapped as { name: string }).name;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Ban jest.spyOn/vi.spyOn stubs on low-level DOM methods (dispatchEvent, addEventListener, querySelector, ...) - fail the real boundary instead of the platform plumbing.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          mockNamespaces: {
            type: 'array',
            items: { type: 'string' },
            description: 'Mock namespaces to check (default jest; add vi).',
          },
          methods: {
            type: 'array',
            items: { type: 'string' },
            description:
              'DOM method names to flag; replaces the default list when set.',
          },
          allowGlobals: {
            type: 'array',
            items: { type: 'string' },
            description: 'Extra receiver names treated as boundaries.',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    messages: {
      domMethodSpy:
        'Spying on DOM method "{{method}}" replaces the platform boundary the code under test calls. Trigger the real failure - throwing setter, invalid state, rejected promise - instead of stubbing {{method}}.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const namespaces = new Set(
      options.mockNamespaces ?? DEFAULT_MOCK_NAMESPACES,
    );
    const methods = new Set(options.methods ?? DEFAULT_DOM_METHODS);
    const globals = new Set([
      ...DEFAULT_GLOBAL_RECEIVERS,
      ...(options.allowGlobals ?? []),
    ]);

    return {
      CallExpression(node) {
        const callee = callParts(node).callee;
        if (callee === undefined || callee.type !== 'MemberExpression') {
          return;
        }
        if (propertyName(callee) !== 'spyOn') return;
        const namespace = memberParts(callee).object;
        if (namespace === undefined || !isCalleeNamed(namespace, namespaces)) {
          return;
        }

        const args = nodeArguments(node);
        if (args.length < 2) return;
        const method = stringLiteral(unwrapExpression(args[1]));
        if (method === null || !methods.has(method)) return;

        const receiver = receiverName(args[0]);
        if (receiver !== null && globals.has(receiver)) return;

        context.report({
          node,
          messageId: 'domMethodSpy',
          data: { method },
        });
      },
    };
  },
};

export default rule;
