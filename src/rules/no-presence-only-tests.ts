// Flags test blocks that assert only presence/visibility/state-existence
// in a rendered-DOM context. Swapping toBeInTheDocument for toBeVisible,
// toBeEnabled, or toBeNull does not make a test substantive - a block must
// contain at least one strong matcher (value, attribute, accessible name,
// length, error, or argumented call assertion) or it is render-existence
// theater.
//
// Three reports:
// - missingStrongAssertion: DOM-context block whose every matcher is weak.
// - tautologicalText: a query paired with an assertion on the SAME
//   property it pinned down, repeating the same literal. Text queries
//   (*ByText) pair with toHaveTextContent/toBe; accessible-name queries
//   (*ByLabelText/*ByAltText/*ByTitle and *ByRole's `name` option) pair
//   only with toHaveAccessibleName - a text-content assert after an
//   accName query asserts a different property and stays legal.
//   Await/TS-cast/chain wrappers around the expect() argument are
//   unwrapped first, so `expect(await screen.findByText('X'))` cannot
//   hide the tautology.
// - bareCallAssertion: toHaveBeenCalled() with no arguments - assert what
//   was passed or how many times, not that it ran.
//
// Only direct expect().to*() chains (including Vitest expect.soft())
// inside it()/test() callbacks are inspected. Custom assertion helpers
// produce no direct chains, so blocks that delegate to them are not
// flagged. Expects outside test callbacks (helpers, beforeEach, describe
// bodies) are ignored.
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

// Tautology pairing is property-matched: a query only tautologizes an
// assertion on the SAME property it pinned down.
// - TEXT_QUERIES: the queried literal IS the element's text, so
//   toHaveTextContent/toBe repeating it proves nothing.
// - ACCNAME_QUERIES: the queried literal feeds the accessible name
//   (label text, img alt, title fallback), so only toHaveAccessibleName
//   repeating it is tautological - toHaveTextContent asserts a different
//   property and stays legal.
// - ROLE_QUERIES: the queried text lives in the options `name` property
//   and pairs with toHaveAccessibleName like the other accName queries.
// ByPlaceholderText/ByDisplayValue literals are neither text content nor
// accessible name, so they get no tautology pairing.
const TEXT_QUERIES = new Set([
  'getByText',
  'findByText',
  'queryByText',
  'getAllByText',
  'findAllByText',
  'queryAllByText',
]);

const ACCNAME_QUERIES = new Set([
  'getByLabelText',
  'findByLabelText',
  'queryByLabelText',
  'getAllByLabelText',
  'findAllByLabelText',
  'queryAllByLabelText',
  'getByAltText',
  'findByAltText',
  'queryByAltText',
  'getAllByAltText',
  'findAllByAltText',
  'queryAllByAltText',
  'getByTitle',
  'findByTitle',
  'queryByTitle',
  'getAllByTitle',
  'findAllByTitle',
  'queryAllByTitle',
]);

const ROLE_QUERIES = new Set([
  'getByRole',
  'findByRole',
  'queryByRole',
  'getAllByRole',
  'findAllByRole',
  'queryAllByRole',
]);

const TAUTOLOGY_MATCHERS = new Set(['toHaveTextContent', 'toBe']);
const ACCNAME_TAUTOLOGY_MATCHERS = new Set(['toHaveAccessibleName']);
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
  // 'text' pairs with toHaveTextContent/toBe; 'accname' pairs only with
  // toHaveAccessibleName - the tautology check is property-matched.
  queryKind: 'text' | 'accname' | null;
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

function isIdentifierNamed(node: AstNode | undefined, name: string): boolean {
  return (
    node !== undefined &&
    node.type === 'Identifier' &&
    (node as { name: string }).name === name
  );
}

function isExpectCall(node: AstNode | undefined): boolean {
  if (node === undefined || node.type !== 'CallExpression') return false;
  const callee = callParts(node).callee;
  if (isCalleeNamed(callee, new Set(['expect']))) return true;
  // Vitest's expect.soft(...) asserts without aborting the test - same
  // chain shape, so it is inspected identically.
  if (
    callee !== undefined &&
    callee.type === 'MemberExpression' &&
    memberParts(callee).computed !== true
  ) {
    const parts = memberParts(callee);
    return (
      isIdentifierNamed(parts.object, 'expect') &&
      isIdentifierNamed(parts.property, 'soft')
    );
  }
  return false;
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

// String literal or no-substitution template (`'X'`, `"X"`, `` `X` ``).
function stringLiteral(node: AstNode | undefined): string | null {
  if (node === undefined) return null;
  if (node.type === 'Literal') {
    const value = (node as { value?: unknown }).value;
    return typeof value === 'string' ? value : null;
  }
  if (node.type === 'TemplateLiteral') {
    const template = node as {
      expressions?: unknown[];
      quasis?: { value?: { cooked?: unknown } }[];
    };
    if (
      Array.isArray(template.expressions) &&
      template.expressions.length > 0
    ) {
      return null;
    }
    const quasis = template.quasis;
    if (!Array.isArray(quasis) || quasis.length !== 1) return null;
    const cooked = quasis[0]?.value?.cooked;
    return typeof cooked === 'string' ? cooked : null;
  }
  return null;
}

// Unwrap expression wrappers so `expect(await screen.findByText('X'))`
// and `expect((x as T)!)` still resolve to the inner call/identifier -
// awaiting or casting must not hide the queried literal. AwaitExpression
// carries `.argument`; every other wrapper carries `.expression`.
// Node types that wrap an inner expression without changing semantics.
const UNWRAP_EXPRESSION_TYPES = new Set([
  'AwaitExpression',
  'TSAsExpression',
  'TSTypeAssertion',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'ChainExpression',
]);

function unwrapExpression(node: AstNode | undefined): AstNode | undefined {
  let current = node;
  for (let depth = 0; depth < 4 && current !== undefined; depth += 1) {
    const type = (current as { type: string }).type;
    if (UNWRAP_EXPRESSION_TYPES.has(type)) {
      current = (
        current as unknown as {
          expression?: AstNode;
          argument?: AstNode;
        }
      )[type === 'AwaitExpression' ? 'argument' : 'expression'] as AstNode;
      continue;
    }
    return current;
  }
  return current;
}

// Static name of an object key: Identifier (`{ name: ... }`) or string
// Literal (`{ 'name': ... }`); anything else is not statically known.
function staticKeyName(key: AstNode | undefined): string | null {
  if (key === undefined) return null;
  if (key.type === 'Identifier') {
    return (key as { name: string }).name;
  }
  if (key.type === 'Literal') {
    const value = (key as { value?: unknown }).value;
    return typeof value === 'string' ? value : null;
  }
  return null;
}

// The literal a *ByRole query pins down lives in the options object's
// `name` property, not the first (role) argument.
function roleQueryName(callNode: AstNode): string | null {
  const options = nodeArguments(callNode)[1];
  if (options === undefined || options.type !== 'ObjectExpression') {
    return null;
  }
  const properties = (options as unknown as { properties?: AstNode[] })
    .properties;
  if (!Array.isArray(properties)) return null;
  for (const prop of properties) {
    if (prop.type !== 'Property') continue;
    const key = (prop as unknown as { key?: AstNode }).key;
    if (staticKeyName(key) !== 'name') continue;
    return stringLiteral(
      (prop as unknown as { value?: AstNode }).value as AstNode | undefined,
    );
  }
  return null;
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

  const expectArg = unwrapExpression(nodeArguments(expectNode)[0]);
  let queriedText: string | null = null;
  let queryKind: ExpectChain['queryKind'] = null;
  if (expectArg !== undefined && expectArg.type === 'CallExpression') {
    const callee = callParts(expectArg).callee;
    if (callee !== undefined && callee.type === 'MemberExpression') {
      const queryName = propertyName(callee) ?? '';
      if (TEXT_QUERIES.has(queryName)) {
        queriedText = stringLiteral(nodeArguments(expectArg)[0]);
        queryKind = 'text';
      } else if (
        ACCNAME_QUERIES.has(queryName) ||
        ROLE_QUERIES.has(queryName)
      ) {
        queriedText = ROLE_QUERIES.has(queryName)
          ? roleQueryName(expectArg)
          : stringLiteral(nodeArguments(expectArg)[0]);
        queryKind = 'accname';
      }
    }
  }

  const matcherArgs = nodeArguments(outerCall);
  return {
    node: outerCall,
    matcher,
    negated,
    matcherArgCount: matcherArgs.length,
    queriedText,
    queryKind,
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

          const tautologyMatchers =
            chain.queryKind === 'accname'
              ? ACCNAME_TAUTOLOGY_MATCHERS
              : TAUTOLOGY_MATCHERS;
          if (
            !chain.negated &&
            tautologyMatchers.has(matcher) &&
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
