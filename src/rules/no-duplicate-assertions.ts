// Flags repeated assertions on the same target inside one test block.
// Agents pad single-assertion tests with mechanical doubles to satisfy
// strong-matcher gates:
//
//   expect(container).toBeEmptyDOMElement();
//   expect(container.innerHTML).toBe('');
//
// Two expect() chains are duplicates when they assert the SAME target
// (normalized source text of the expect() argument) and either:
//   - exact repeat: same matcher, same negation, same argument source;
//   - presence overlap: distinct matchers from the same equivalence
//     class (toBeInTheDocument/toBeVisible both only prove the element
//     exists and is rendered).
//
// Deliberately conservative: matchers with different argument literals
// (toHaveTextContent('a') vs toHaveTextContent('b')), different targets,
// and negation mismatches (.not vs plain) are all meaningful and pass.
// Cross-property pairs like container vs container.innerHTML are NOT
// detected - that needs DOM semantics a syntactic rule cannot see.
//
// Options: `testFunctions` extends the callee names treated as test
// blocks (default it/test).

import type { Rule } from 'eslint';

import {
  type AstNode,
  callParts,
  DEFAULT_TEST_FUNCTIONS,
  isExpectCall,
  isTestCall,
  memberParts,
  nodeArguments,
  propertyName,
  testCallback,
  testName,
  unwrapExpression,
  walkSpecBlock,
} from '../spec-ast';

const CHAIN_LINKS = new Set(['not', 'resolves', 'rejects']);

// Matcher families that assert the same property - two DIFFERENT
// matchers from one family on one target are redundant. Exact repeats
// (same matcher + same args) are caught separately for every matcher.
const EQUIVALENCE_GROUPS: ReadonlyArray<ReadonlySet<string>> = [
  new Set(['toBeInTheDocument', 'toBeVisible']),
];

interface Options {
  testFunctions?: string[];
}

interface Assertion {
  node: AstNode;
  matcher: string;
  negated: boolean;
  targetKey: string;
  argKey: string;
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Climbs the member/call chain above an expect() call and returns the
 * assertion shape, or null when the chain is not a matcher call
 * (bare expect(x) with no .to*()). Mirrors the chain walk in
 * no-presence-only-tests but keeps only what duplication needs.
 */
function inspectAssertion(
  expectNode: AstNode,
  sourceCode: Rule.RuleContext['sourceCode'],
): Assertion | null {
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
  const targetKey =
    expectArg === undefined ? '' : normalizeText(sourceCode.getText(expectArg));
  const argKey = normalizeText(
    nodeArguments(outerCall)
      .map((arg) => sourceCode.getText(arg))
      .join(','),
  );

  return { node: outerCall, matcher, negated, targetKey, argKey };
}

function sameGroup(a: Assertion, b: Assertion): boolean {
  if (a.matcher === b.matcher) return a.argKey === b.argKey;
  return EQUIVALENCE_GROUPS.some(
    (group) => group.has(a.matcher) && group.has(b.matcher),
  );
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Flag duplicate assertions on the same expect() target inside a test block - exact repeats and presence-equivalent matcher pairs are padding, not coverage.',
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
      duplicateAssertion:
        'Duplicate assertion in "{{name}}": "{{matcher}}" repeats an earlier check on the same target. Keep one assertion per property.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const testFunctions = new Set(
      options.testFunctions ?? DEFAULT_TEST_FUNCTIONS,
    );
    const visitorKeys = context.sourceCode.visitorKeys;
    const { sourceCode } = context;

    return {
      CallExpression(node) {
        if (!isTestCall(node, testFunctions)) return;
        const callback = testCallback(node);
        if (callback === null) return;
        const body = (callback as { body?: AstNode }).body;
        if (body === undefined) return;

        const assertions: Assertion[] = [];
        walkSpecBlock(body, visitorKeys, testFunctions, (current) => {
          if (current.type === 'CallExpression' && isExpectCall(current)) {
            const assertion = inspectAssertion(current, sourceCode);
            if (assertion !== null) assertions.push(assertion);
          }
        });

        const seen: Assertion[] = [];
        for (const assertion of assertions) {
          const duplicate = seen.find(
            (prior) =>
              prior.targetKey === assertion.targetKey &&
              prior.negated === assertion.negated &&
              sameGroup(prior, assertion),
          );
          if (duplicate !== undefined) {
            context.report({
              node: assertion.node,
              messageId: 'duplicateAssertion',
              data: {
                matcher: assertion.matcher,
                name: testName(node) ?? 'test',
              },
            });
          } else {
            seen.push(assertion);
          }
        }
      },
    };
  },
};

export default rule;
