// Bans packing evaluated conditions into arrays and dispatching on the bag
// (.some()/.every()/.includes()/...) instead of expressing them as control
// flow. The shape hides every branch from syntax-counting gates (leaf
// counters, cyclomatic/cognitive complexity) while being strictly worse
// code: eager evaluation, no short-circuit, and negation puzzles like
// `!bag.includes(true)`.
//
// Three signatures are reported:
//   1. `.includes(true|false)` on any receiver - searching a boolean bag
//      for a literal is never the right tool.
//   2. A "condition set" - an array literal (or a single-assignment alias
//      of one) whose majority of elements are already-evaluated conditions
//      (predicate-named calls, logical/unary/binary expressions, ternaries)
//      - consumed by .some/.every/.find/.filter/.includes.
//   3. `.map()/.flatMap()` feeding `.some()/.every()` with a Boolean or
//      identity callback - deferred evaluation of the same bag.
//
// Deliberately legal: truthiness bags over data (`[level, search].some(
// Boolean)`), real predicates over mapped data (`xs.map(f).some(g)`),
// non-boolean membership checks, and the predicate-table idiom
// (`RULES.some((rule) => rule(input))`) - arrays of functions are lazy,
// named, and short-circuiting.

import type { Rule } from 'eslint';
import {
  DISPATCH_METHODS,
  isBooleanIdentityCallback,
  isBooleanLiteral,
  isConditionSet,
  MAP_METHODS,
  memberCallMethod,
  memberCallReceiver,
  resolveSingleDefInit,
  unwrapExpression,
} from '../condition-dispatch';

const DEFAULT_MIN_OPERANDS = 3;

interface Options {
  minOperands?: number;
}

function isMapChainReceiver(node: Rule.Node): boolean {
  const receiver = memberCallReceiver(node);
  if (!receiver || receiver.type !== 'CallExpression') return false;
  const method = memberCallMethod(receiver);
  return method !== null && MAP_METHODS.has(method);
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbid packing evaluated conditions into arrays and aggregating them with .some()/.every()/.includes() - use named predicates, early returns, or a predicate table.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          minOperands: {
            type: 'integer',
            minimum: 2,
            description:
              'Minimum condition-shaped elements for an array literal to count as a condition set.',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ minOperands: DEFAULT_MIN_OPERANDS }],
    messages: {
      conditionSetDispatch:
        'Conditions packed into an array and aggregated via .{{method}}() hide branches from complexity gates - use named predicates, early returns, or a predicate table.',
      booleanLiteralIncludes:
        '.includes(true|false) searches a boolean bag for a literal - use .some()/.every() or name the predicate.',
      mapChainDispatch:
        '.map().{{method}}() evaluates every item eagerly, then checks the bag - call the predicate directly in .some()/.every().',
    },
  },
  create(context) {
    const options = context.options[0] as Options | undefined;
    const minOperands = options?.minOperands ?? DEFAULT_MIN_OPERANDS;

    // Array literal behind the receiver: direct literal, or a
    // single-assignment alias that scope analysis can prove.
    function conditionSetReceiver(node: Rule.Node): Rule.Node | null {
      const receiver = memberCallReceiver(node);
      if (!receiver) return null;
      if (receiver.type === 'ArrayExpression') return receiver;
      if (receiver.type !== 'Identifier') return null;
      const init = resolveSingleDefInit(
        receiver,
        context.sourceCode.getScope(node),
      );
      const unwrapped = init ? unwrapExpression(init) : null;
      return unwrapped?.type === 'ArrayExpression' ? unwrapped : null;
    }

    return {
      CallExpression(node) {
        const method = memberCallMethod(node);
        if (!method) return;
        const args =
          (node as unknown as { arguments?: Rule.Node[] }).arguments ?? [];
        const firstArg = args[0] ? unwrapExpression(args[0]) : null;

        if (method === 'includes' && firstArg && isBooleanLiteral(firstArg)) {
          context.report({ node, messageId: 'booleanLiteralIncludes' });
          return;
        }

        if (DISPATCH_METHODS.has(method)) {
          const receiver = conditionSetReceiver(node);
          if (receiver && isConditionSet(receiver, minOperands)) {
            context.report({
              node,
              messageId: 'conditionSetDispatch',
              data: { method },
            });
            return;
          }
        }

        const aggregatesBooleans = method === 'some' || method === 'every';
        if (
          aggregatesBooleans &&
          firstArg &&
          isBooleanIdentityCallback(firstArg) &&
          isMapChainReceiver(node)
        ) {
          context.report({
            node,
            messageId: 'mapChainDispatch',
            data: { method },
          });
        }
      },
    };
  },
};

export default rule;
