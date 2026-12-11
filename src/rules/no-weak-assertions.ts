// Flags test blocks whose every assertion is a weak presence check
// (toBeInTheDocument, toBeDefined, toBeTruthy, ...). A block that only
// proves "the element exists" passes when the component renders nothing
// meaningful - it is render-existence theater, not a behavior test.
//
// Only direct expect().to*() chains inside it()/test() callbacks are
// inspected. Custom assertion helpers produce no direct chains, so
// blocks that delegate to them are not flagged; blocks mixing weak and
// strong matchers pass. Expects outside test callbacks (helpers,
// beforeEach, describe bodies) are ignored.
//
// Options: `weakMatchers` replaces the default weak set; `testFunctions`
// extends the callee names treated as test blocks (default it/test).

import type { Rule } from 'eslint';

type AstNode = Rule.Node;

const DEFAULT_WEAK_MATCHERS = [
  'toBeInTheDocument',
  'toBeDefined',
  'toBeTruthy',
  'toBeNull',
  'toBeFalsy',
];

const DEFAULT_TEST_FUNCTIONS = ['it', 'test'];

const CHAIN_LINKS = new Set(['not', 'resolves', 'rejects']);

// Presence checks are only theater in a rendered-DOM context: a pure
// function spec asserting `expect(result).toBeNull()` is stating the
// contract, not proving an element exists. A block counts as
// DOM-context when it renders or uses Testing Library queries.
const QUERY_HELPER = /^(?:get|query|find)(?:All)?By[A-Z]/;
const RENDER_CALLS = new Set(['render', 'renderHook', 'renderIntoDocument']);

interface Options {
  weakMatchers?: string[];
  testFunctions?: string[];
}

interface BlockScan {
  matchers: string[];
  domSignal: boolean;
}

interface MemberParts {
  object?: AstNode;
  property?: AstNode;
  computed?: boolean;
}

function memberParts(node: AstNode): MemberParts {
  return node as unknown as MemberParts;
}

function propertyName(member: AstNode): string | null {
  const parts = memberParts(member);
  const property = parts.property;
  if (parts.computed === true || property === undefined) return null;
  if (property.type !== 'Identifier') return null;
  return property.name;
}

function isCalleeNamed(node: AstNode | undefined, names: ReadonlySet<string>) {
  return (
    node !== undefined &&
    node.type === 'Identifier' &&
    names.has((node as { name: string }).name)
  );
}

function isExpectCall(node: AstNode | undefined): boolean {
  if (node === undefined || node.type !== 'CallExpression') return false;
  const callee = (node as unknown as { callee?: AstNode }).callee;
  return isCalleeNamed(callee, new Set(['expect']));
}

/**
 * Returns the matcher name when `node` is an
 * `expect(...)[.not|.resolves|.rejects].toX(...)` call, else null.
 */
function expectMatcherName(node: AstNode): string | null {
  if (node.type !== 'CallExpression') return null;
  const callee = (node as unknown as { callee?: AstNode }).callee;
  if (callee === undefined || callee.type !== 'MemberExpression') return null;
  const name = propertyName(callee);
  if (name === null || !name.startsWith('to')) return null;

  // Walk the object chain down to the expect() call. Member links are
  // chain modifiers (not/resolves/rejects); anything else means this is
  // not an assertion chain (e.g. obj.toString()).
  let current = memberParts(callee).object;
  while (current !== undefined && current.type === 'MemberExpression') {
    const link = propertyName(current);
    if (link === null || !CHAIN_LINKS.has(link)) return null;
    current = memberParts(current).object;
  }
  return isExpectCall(current) ? name : null;
}

function isFunctionNode(node: AstNode | undefined): boolean {
  return (
    node !== undefined &&
    (node.type === 'ArrowFunctionExpression' ||
      node.type === 'FunctionExpression')
  );
}

function nodeArguments(node: AstNode): AstNode[] {
  const args = (node as { arguments?: unknown }).arguments;
  return Array.isArray(args) ? (args as AstNode[]) : [];
}

function testCallback(node: AstNode): AstNode | null {
  const args = nodeArguments(node);
  const last = args[args.length - 1];
  return isFunctionNode(last) ? (last as AstNode) : null;
}

/**
 * True when `node` declares a test block: `it(...)`, `it.skip(...)`,
 * `it.each(...)(...)`, or any configured testFunctions name.
 */
function isTestCall(node: AstNode, testFunctions: ReadonlySet<string>) {
  if (node.type !== 'CallExpression') return false;
  const callee = (node as unknown as { callee?: AstNode }).callee;
  if (callee === undefined) return false;

  if (callee.type === 'Identifier') {
    return isCalleeNamed(callee, testFunctions);
  }

  if (callee.type === 'MemberExpression') {
    // it.skip(...), it.only(...), it.concurrent(...)
    return isCalleeNamed(memberParts(callee).object, testFunctions);
  }

  if (callee.type === 'CallExpression') {
    // it.each(cases)(name, fn) - the outer callee is the each() call.
    const inner = (callee as unknown as { callee?: AstNode }).callee;
    return (
      inner !== undefined &&
      inner.type === 'MemberExpression' &&
      isCalleeNamed(memberParts(inner).object, testFunctions)
    );
  }

  return false;
}

function testName(node: AstNode): string | null {
  const first = nodeArguments(node)[0] as
    { type?: string; value?: unknown } | undefined;
  return first !== undefined &&
    first.type === 'Literal' &&
    typeof first.value === 'string'
    ? first.value
    : null;
}

function isDomSignal(node: AstNode): boolean {
  if (node.type !== 'CallExpression') return false;
  const callee = (node as unknown as { callee?: AstNode }).callee;
  if (callee === undefined) return false;
  if (callee.type === 'Identifier') {
    const name = (callee as { name: string }).name;
    return RENDER_CALLS.has(name) || QUERY_HELPER.test(name);
  }
  if (callee.type === 'MemberExpression') {
    // screen.getByText(...), within(el).queryByRole(...)
    return QUERY_HELPER.test(propertyName(callee) ?? '');
  }
  return false;
}

function isAstNode(value: unknown): value is AstNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { type?: unknown }).type === 'string'
  );
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbid test blocks whose only assertions are weak presence checks (toBeInTheDocument, toBeDefined, toBeTruthy, ...) - assert observable behavior instead.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          weakMatchers: {
            type: 'array',
            items: { type: 'string' },
            description: 'Matcher names treated as weak presence checks.',
          },
          testFunctions: {
            type: 'array',
            items: { type: 'string' },
            description: 'Callee names treated as test blocks.',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    messages: {
      weakOnlyAssertions:
        'Test "{{name}}" only asserts weak presence checks ({{matchers}}) - assert observable behavior, text, values, or state instead of mere existence.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const weakMatchers = new Set(options.weakMatchers ?? DEFAULT_WEAK_MATCHERS);
    const testFunctions = new Set(
      options.testFunctions ?? DEFAULT_TEST_FUNCTIONS,
    );
    const visitorKeys = context.sourceCode.visitorKeys;

    function collectMatchers(root: AstNode): BlockScan {
      const scan: BlockScan = { matchers: [], domSignal: false };
      const walk = (node: AstNode): void => {
        if (node !== root && isTestCall(node, testFunctions)) return;
        if (node.type === 'CallExpression') {
          const matcher = expectMatcherName(node);
          if (matcher !== null) scan.matchers.push(matcher);
          if (isDomSignal(node)) scan.domSignal = true;
        }
        for (const key of visitorKeys[node.type] ?? []) {
          const value = (node as unknown as Record<string, unknown>)[key];
          if (Array.isArray(value)) {
            for (const child of value) {
              if (isAstNode(child)) walk(child);
            }
          } else if (isAstNode(value)) {
            walk(value);
          }
        }
      };
      walk(root);
      return scan;
    }

    return {
      CallExpression(node) {
        if (!isTestCall(node, testFunctions)) return;
        const callback = testCallback(node);
        if (callback === null) return;
        const body = (callback as { body?: AstNode }).body;
        if (body === undefined) return;

        const scan = collectMatchers(body);
        const matchers = scan.matchers;
        const domContext =
          scan.domSignal || matchers.includes('toBeInTheDocument');
        if (
          domContext &&
          matchers.length > 0 &&
          matchers.every((matcher) => weakMatchers.has(matcher))
        ) {
          context.report({
            node,
            messageId: 'weakOnlyAssertions',
            data: {
              name: testName(node) ?? '<anonymous>',
              matchers: [...new Set(matchers)].join(', '),
            },
          });
        }
      },
    };
  },
};

export default rule;
