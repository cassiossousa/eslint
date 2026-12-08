// Any maximal mixed logical chain with more than `maxOperands` leaf
// conditions fails (default 4; configurable per config scope via rule
// options). Only operators listed in `operators` (default all three)
// flatten into the count; a disabled operator counts as one opaque leaf.
// ESLint drops paren nodes, so flattening nested enabled LogicalExpressions
// handles parentheses for free.
//
// Boolean-dispatch operands are not opaque: `.some()`/`.every()` over an
// array literal are an OR/AND over the elements and `.includes(true|false)`
// searches a bag of booleans, so they contribute their element count via
// `dispatchLeafCount` (shared with `no-boolean-dispatch`, which bans the
// evaluated-condition variants outright).

import type { Rule } from 'eslint';
import { dispatchLeafCount } from '../condition-dispatch';

const DEFAULT_MAX_LEAF_CONDITIONS = 4;
const ALL_OPERATORS = ['&&', '||', '??'] as const;

type LogicalOperator = (typeof ALL_OPERATORS)[number];

type LintNode = Rule.Node & { parent?: LintNode };

function isEnabledLogical(
  node: LintNode | null | undefined,
  enabled: ReadonlySet<string>,
): boolean {
  return (
    node?.type === 'LogicalExpression' &&
    enabled.has((node as unknown as { operator: string }).operator)
  );
}

function countLeafConditions(
  node: LintNode,
  enabled: ReadonlySet<string>,
): number {
  if (isEnabledLogical(node, enabled)) {
    const expr = node as unknown as { left: LintNode; right: LintNode };
    return (
      countLeafConditions(expr.left, enabled) +
      countLeafConditions(expr.right, enabled)
    );
  }
  return dispatchLeafCount(node) ?? 1;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow logical expressions with more than 4 leaf conditions across &&, ||, and ?? - long condition chains hide precedence and invite copy-paste drift. Boolean-dispatch array operands (.some()/.every()/.includes(true|false) on literals) count their elements.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          maxOperands: {
            type: 'integer',
            minimum: 1,
            description: 'Maximum leaf conditions allowed per logical chain.',
          },
          operators: {
            type: 'array',
            items: { enum: [...ALL_OPERATORS] },
            minItems: 1,
            uniqueItems: true,
            description:
              'Logical operators flattened when counting leaf conditions; unlisted operators count as one leaf.',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [
      {
        maxOperands: DEFAULT_MAX_LEAF_CONDITIONS,
        operators: [...ALL_OPERATORS],
      },
    ],
    messages: {
      tooManyLeafConditions:
        'Logical expression has {{count}} leaf conditions (max {{max}}) - split the chain into named steps.',
    },
  },
  create(context) {
    const options = context.options[0] as
      { maxOperands?: number; operators?: LogicalOperator[] } | undefined;
    const maxOperands = options?.maxOperands ?? DEFAULT_MAX_LEAF_CONDITIONS;
    const enabled: ReadonlySet<string> = new Set(
      options?.operators ?? ALL_OPERATORS,
    );
    return {
      LogicalExpression(node) {
        const lintNode = node as LintNode;
        const operator = (lintNode as unknown as { operator?: string })
          .operator;
        if (!operator || !enabled.has(operator)) return;
        // Only maximal chains report: an enabled node nested inside another
        // enabled logical expression is counted by its outermost root.
        const parent = lintNode.parent;
        if (
          parent?.type === 'LogicalExpression' &&
          enabled.has((parent as unknown as { operator: string }).operator)
        ) {
          return;
        }
        const count = countLeafConditions(lintNode, enabled);
        if (count > maxOperands) {
          context.report({
            node,
            messageId: 'tooManyLeafConditions',
            data: { count, max: maxOperands },
          });
        }
      },
    };
  },
};

export default rule;
