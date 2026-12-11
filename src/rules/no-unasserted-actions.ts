// Flags DOM/user interactions inside test blocks that have no expect()
// assertion after them. fireEvent.click(...), user.click(...),
// userEvent.type(...), el.dispatchEvent(...), and friends mutate state -
// a test that interacts and never asserts what changed exercised code
// for coverage without verifying behavior. This is the trailing-action
// twin of no-presence-only-tests: presence rules require a strong
// matcher somewhere in the block; this rule requires the assertion to
// come AFTER the interaction it should observe.
//
// Detection is positional: within one it()/test() block, every
// interaction call must be followed (in source order) by at least one
// expect()/expect.soft() call. Interactions nested inside an expect()
// argument - expect(() => user.click()).toThrow() - are exempt because
// the assertion wraps them. Nested test blocks are not descended into.
//
// Interaction shapes detected:
// - member calls whose property is a user-event/fire-event method
//   (click, type, keyboard, clear, selectOptions, tab, hover, upload,
//   paste, dblClick, tripleClick, pointer) - covers user.*, userEvent.*,
//   fireEvent.*, and element.click()-style calls;
// - fireEvent(...) called directly;
// - .dispatchEvent(...) on any receiver.
//
// Options: `testFunctions` extends the callee names treated as test
// blocks (default it/test). The interaction method list is fixed.

import type { Rule } from 'eslint';

import {
  type AstNode,
  callParts,
  DEFAULT_TEST_FUNCTIONS,
  isCalleeNamed,
  isExpectCall,
  isIdentifierNamed,
  isTestCall,
  memberParts,
  propertyName,
  testCallback,
  testName,
  walkSpecBlock,
} from '../spec-ast';

const USER_EVENT_METHODS = new Set([
  'click',
  'dblClick',
  'tripleClick',
  'type',
  'keyboard',
  'clear',
  'selectOptions',
  'tab',
  'hover',
  'unhover',
  'upload',
  'paste',
  'pointer',
]);

const INTERACTION_GLOBALS = new Set(['fireEvent', 'userEvent']);

interface Options {
  testFunctions?: string[];
}

interface Range {
  start: number;
  end: number;
}

function nodeRange(node: AstNode): Range {
  const range = (node as unknown as { range?: [number, number] }).range;
  return range === undefined
    ? { start: 0, end: 0 }
    : { start: range[0], end: range[1] };
}

function interactionName(node: AstNode): string | null {
  if (node.type !== 'CallExpression') return null;
  const callee = callParts(node).callee;
  if (callee === undefined) return null;

  // fireEvent(node, event) / userEvent(...) - direct call form.
  if (isCalleeNamed(callee, INTERACTION_GLOBALS)) {
    return 'fireEvent';
  }
  if (callee.type !== 'MemberExpression') return null;

  const name = propertyName(callee);
  if (name === 'dispatchEvent') return 'dispatchEvent';
  if (name !== null && USER_EVENT_METHODS.has(name)) return name;

  // fireEvent.click(...), userEvent.type(...) - any member call on the
  // fireEvent namespace is an interaction (userEvent.* is already
  // covered by the method-name check above).
  const object = memberParts(callee).object;
  if (object !== undefined && isIdentifierNamed(object, 'fireEvent')) {
    return name ?? 'fireEvent';
  }
  return null;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require an expect() assertion after every DOM/user interaction inside a test block - unasserted fireEvent/userEvent/dispatchEvent calls are coverage theater.',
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
      unassertedAction:
        'Interaction "{{method}}" has no expect() assertion after it in "{{name}}". Assert the state change the interaction should cause, or delete the interaction.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const testFunctions = new Set(
      options.testFunctions ?? DEFAULT_TEST_FUNCTIONS,
    );
    const visitorKeys = context.sourceCode.visitorKeys;

    return {
      CallExpression(node) {
        if (!isTestCall(node, testFunctions)) return;
        const callback = testCallback(node);
        if (callback === null) return;
        const body = (callback as { body?: AstNode }).body;
        if (body === undefined) return;

        const interactions: { node: AstNode; name: string; range: Range }[] =
          [];
        const expectRanges: Range[] = [];

        walkSpecBlock(body, visitorKeys, testFunctions, (current) => {
          if (current.type !== 'CallExpression') return;
          if (isExpectCall(current)) {
            expectRanges.push(nodeRange(current));
            return;
          }
          const name = interactionName(current);
          if (name !== null) {
            interactions.push({
              node: current,
              name,
              range: nodeRange(current),
            });
          }
        });

        for (const interaction of interactions) {
          // Exempt interactions wrapped inside an expect() argument -
          // the assertion observes them directly.
          const insideExpect = expectRanges.some(
            (range) =>
              interaction.range.start >= range.start &&
              interaction.range.end <= range.end,
          );
          if (insideExpect) continue;
          const asserted = expectRanges.some(
            (range) => range.start > interaction.range.end,
          );
          if (!asserted) {
            context.report({
              node: interaction.node,
              messageId: 'unassertedAction',
              data: {
                method: interaction.name,
                name: testName(node) ?? 'test',
              },
            });
          }
        }
      },
    };
  },
};

export default rule;
