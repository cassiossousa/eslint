// Flags test blocks that assert only presence/visibility/state-existence
// in a rendered-DOM context. Swapping toBeInTheDocument for toBeVisible,
// toBeEnabled, or toBeNull does not make a test substantive - a block must
// contain at least one strong matcher (value, attribute, accessible name,
// length, error, or argumented call assertion) or it is render-existence
// theater.
//
// Three reports:
// - missingStrongAssertion: DOM-context block whose every matcher is weak.
// - tautologicalText: *ByText('X') paired with toHaveTextContent('X') or
//   .toBe('X') - querying and asserting the same literal proves nothing.
// - bareCallAssertion: toHaveBeenCalled() with no arguments - assert what
//   was passed or how many times, not that it ran.
//
// Only direct expect().to*() chains inside it()/test() callbacks are
// inspected. Custom assertion helpers produce no direct chains, so blocks
// that delegate to them are not flagged. Expects outside test callbacks
// (helpers, beforeEach, describe bodies) are ignored.
//
// The DOM-context gate keeps pure-function contract specs legal:
// expect(fn()).toBeNull() states the contract; it is not element-existence
// theater. A block counts as DOM-context when it renders or uses Testing
// Library queries.
//
// Options: `testFunctions` extends the callee names treated as test
// blocks (default it/test). The strong matcher list is fixed.

import type { Rule } from 'eslint';

type AstNode = Rule.Node;

const STRONG_MATCHERS = new Set([
  'toHaveTextContent',
  'toHaveValue',
  'toHaveDisplayValue',
  'toContainHTML',
  'toHaveAttribute',
  'toHaveAccessibleName',
  'toHaveAccessibleDescription',
  'toHaveClass',
  'toHaveStyle',
  'toBeChecked',
  'toHaveFocus',
  'toHaveBeenCalledWith',
  'toHaveBeenCalledTimes',
  'toHaveBeenNthCalledWith',
  'toHaveBeenLastCalledWith',
  'toHaveReturnedWith',
  'toBe',
  'toEqual',
  'toStrictEqual',
  'toMatchObject',
  'toContain',
  'toContainEqual',
  'toHaveLength',
  'toThrow',
  'toMatch',
  'toBeInstanceOf',
  'toBeGreaterThan',
  'toBeGreaterThanOrEqual',
  'toBeLessThan',
  'toBeLessThanOrEqual',
  'toBeCloseTo',
]);

const BARE_CALL_MATCHERS = new Set(['toHaveBeenCalled']);

const DEFAULT_TEST_FUNCTIONS = ['it', 'test'];

const CHAIN_LINKS = new Set(['not', 'resolves', 'rejects']);

const TEXT_QUERIES = new Set(['getByText', 'findByText', 'queryByText']);
const TAUTOLOGY_MATCHERS = new Set(['toHaveTextContent', 'toBe']);

// Presence checks are only theater in a rendered-DOM context: a pure
// function spec asserting `expect(result).toBeNull()` is stating the
// contract, not proving an element exists. A block counts as
// DOM-context when it renders, uses Testing Library queries/interActions,
// or lives in a file that imports @testing-library/* - the file-level
// signal keeps custom render helpers (renderWithProviders etc.) from
// hiding weak assertions behind an unrecognized call shape.
const QUERY_HELPER = /^(?:get|query|find)(?:All)?By[A-Z]/;
const RENDER_CALLS = new Set([
  'render',
  'renderHook',
  'renderIntoDocument',
  'within',
]);
const INTERACTION_CALLS = new Set(['fireEvent', 'userEvent']);

interface Options {
  testFunctions?: string[];
}

interface BlockScan {
  chains: ExpectChain[];
  domSignal: boolean;
}

interface ExpectChain {
  node: AstNode;
  matcher: string | null;
  negated: boolean;
  matcherArgCount: number;
  queriedText: string | null;
  assertedLiteral: string | null;
}

interface MemberParts {
  object?: AstNode;
  property?: AstNode;
  computed?: boolean;
}

interface CallParts {
  callee?: AstNode;
  arguments?: unknown;
}

function memberParts(node: AstNode): MemberParts {
  return node as unknown as MemberParts;
}

function callParts(node: AstNode): CallParts {
  return node as unknown as CallParts;
}

function nodeArguments(node: AstNode): AstNode[] {
  const args = callParts(node).arguments;
  return Array.isArray(args) ? (args as AstNode[]) : [];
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
  const callee = callParts(node).callee;
  return isCalleeNamed(callee, new Set(['expect']));
}

function isFunctionNode(node: AstNode | undefined): boolean {
  return (
    node !== undefined &&
    (node.type === 'ArrowFunctionExpression' ||
      node.type === 'FunctionExpression')
  );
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
  const callee = callParts(node).callee;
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
    const inner = callParts(callee).callee;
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
  const callee = callParts(node).callee;
  if (callee === undefined) return false;
  if (callee.type === 'Identifier') {
    const name = (callee as { name: string }).name;
    return (
      RENDER_CALLS.has(name) ||
      INTERACTION_CALLS.has(name) ||
      QUERY_HELPER.test(name)
    );
  }
  if (callee.type === 'MemberExpression') {
    // screen.getByText(...), within(el).queryByRole(...), user.click(...)
    const name = propertyName(callee) ?? '';
    return (
      QUERY_HELPER.test(name) ||
      /^click|^type|^keyboard|^clear|^select|^tab$/.test(name)
    );
  }
  return false;
}

function stringLiteral(node: AstNode | undefined): string | null {
  if (node === undefined || node.type !== 'Literal') return null;
  const value = (node as { value?: unknown }).value;
  return typeof value === 'string' ? value : null;
}

/**
 * Extracts the assertion shape of an `expect(...)` call by climbing the
 * member/call chain above it: matcher name, negation, the expect()
 * argument (for *ByText literal detection), and the matcher call's
 * argument count and first literal.
 */
function inspectExpectChain(expectNode: AstNode): ExpectChain | null {
  let current: AstNode = expectNode;
  let negated = false;
  let matcher: string | null = null;
  let outerCall: AstNode | null = null;
  const members: string[] = [];

  for (;;) {
    const parent = (current as { parent?: AstNode }).parent;
    if (parent === undefined) break;

    if (parent.type === 'MemberExpression') {
      const object = memberParts(parent).object;
      if (object !== current) break;
      const name = propertyName(parent);
      if (name === null) break;
      members.push(name);
      current = parent;
      continue;
    }

    if (parent.type === 'CallExpression') {
      const callee = callParts(parent).callee;
      if (callee !== current) break;
      outerCall = parent;
      break;
    }

    break;
  }

  if (outerCall === null) return null;

  for (const name of members) {
    if (name === 'not') negated = true;
    else if (name.startsWith('to')) matcher = name;
    else if (!CHAIN_LINKS.has(name)) return null;
  }
  if (matcher === null) return null;

  const expectArg = nodeArguments(expectNode)[0];
  let queriedText: string | null = null;
  if (expectArg !== undefined && expectArg.type === 'CallExpression') {
    const callee = callParts(expectArg).callee;
    if (
      callee !== undefined &&
      callee.type === 'MemberExpression' &&
      TEXT_QUERIES.has(propertyName(callee) ?? '')
    ) {
      queriedText = stringLiteral(nodeArguments(expectArg)[0]);
    }
  }

  const matcherArgs = nodeArguments(outerCall);
  return {
    node: outerCall,
    matcher,
    negated,
    matcherArgCount: matcherArgs.length,
    queriedText,
    assertedLiteral: stringLiteral(matcherArgs[0]),
  };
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
    type: 'problem',
    docs: {
      description:
        'Require strong behavioral/value/attribute assertions in DOM-context test blocks - presence-only, tautological, and bare-call assertions are theater.',
    },
    schema: [
      {
        type: 'object',
        properties: {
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
      missingStrongAssertion:
        'Test "{{name}}" has no strong assertion - every matcher is a presence/visibility/state-existence check. Assert concrete text, attributes, values, state transitions, or callback arguments - or delete the test.',
      tautologicalText:
        'Tautological assertion: querying by text "{{text}}" and asserting the same literal proves nothing. Assert a derived value, state change, or attribute instead.',
      bareCallAssertion:
        'toHaveBeenCalled() proves only that a mock ran. Assert toHaveBeenCalledWith(...) or toHaveBeenCalledTimes(...) to verify the call actually did the right thing.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const testFunctions = new Set(
      options.testFunctions ?? DEFAULT_TEST_FUNCTIONS,
    );
    const visitorKeys = context.sourceCode.visitorKeys;

    // File-level DOM signal: any @testing-library/* import marks every
    // test block in the file as DOM-context, so weak assertions cannot
    // hide behind custom render/query helpers the per-block walker does
    // not recognize.
    const fileIsDomContext = context.sourceCode.ast.body.some(
      (statement) =>
        statement.type === 'ImportDeclaration' &&
        typeof statement.source.value === 'string' &&
        statement.source.value.startsWith('@testing-library/'),
    );

    function collectChains(root: AstNode): BlockScan {
      const scan: BlockScan = { chains: [], domSignal: false };
      const walk = (node: AstNode): void => {
        if (node !== root && isTestCall(node, testFunctions)) return;
        if (node.type === 'CallExpression') {
          if (isExpectCall(node)) {
            const chain = inspectExpectChain(node);
            if (chain !== null) scan.chains.push(chain);
          }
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

        const scan = collectChains(body);
        const chains = scan.chains;
        if (chains.length === 0) return;

        const domContext =
          fileIsDomContext ||
          scan.domSignal ||
          chains.some((chain) => chain.matcher === 'toBeInTheDocument');
        if (!domContext) return;

        let strongCount = 0;
        let chainReports = 0;
        for (const chain of chains) {
          const matcher = chain.matcher;
          if (matcher === null) continue;

          if (BARE_CALL_MATCHERS.has(matcher) && chain.matcherArgCount === 0) {
            context.report({
              node: chain.node,
              messageId: 'bareCallAssertion',
            });
            chainReports += 1;
            continue;
          }

          if (!STRONG_MATCHERS.has(matcher)) continue;

          if (
            !chain.negated &&
            TAUTOLOGY_MATCHERS.has(matcher) &&
            chain.queriedText !== null &&
            chain.queriedText === chain.assertedLiteral
          ) {
            context.report({
              node: chain.node,
              messageId: 'tautologicalText',
              data: { text: chain.queriedText },
            });
            chainReports += 1;
            continue;
          }

          strongCount += 1;
        }

        // The block-level error fires only when no chain-level report
        // already pinpointed the problem - one precise error per issue.
        if (strongCount === 0 && chainReports === 0) {
          context.report({
            node,
            messageId: 'missingStrongAssertion',
            data: { name: testName(node) ?? '<anonymous>' },
          });
        }
      },
    };
  },
};

export default rule;
