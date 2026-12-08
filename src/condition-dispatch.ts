// Shared detection for boolean-dispatch workarounds: conditions evaluated
// eagerly into an array literal (or a .map() chain) and then aggregated by
// .some()/.every()/.includes()/etc. instead of expressed as control flow.
// Both `no-boolean-dispatch` (bans the shape) and `max-leaf-conditions`
// (counts dispatch arity as leaves) build on these helpers, so the two
// rules can never disagree about what counts as a dispatch.
//
// Everything here is syntactic plus bounded scope resolution (single-def
// identifier aliases). No type information, no cross-function analysis.

import type { Rule, Scope } from 'eslint';

type AstNode = Rule.Node;

interface MemberParts {
  object: AstNode;
  property: AstNode;
  computed: boolean;
}

const PREDICATE_CALLEE =
  /^(?:is|has|can|should|was|were|did|does|are|check|validate|verify|matches|needs|requires|allows|wants)(?:[A-Z]|$)/;

const COMPARISON_OPERATORS = new Set([
  '===',
  '!==',
  '==',
  '!=',
  '<',
  '<=',
  '>',
  '>=',
  'instanceof',
  'in',
]);

const TRANSPARENT_WRAPPERS = new Set([
  'ChainExpression',
  'TSAsExpression',
  'TSTypeAssertion',
  'TSNonNullExpression',
]);

export const DISPATCH_METHODS = new Set([
  'some',
  'every',
  'find',
  'filter',
  'includes',
]);

export const MAP_METHODS = new Set(['map', 'flatMap']);

export function unwrapExpression(
  node: AstNode | null | undefined,
): AstNode | null {
  let current = node ?? null;
  while (
    current &&
    TRANSPARENT_WRAPPERS.has((current as { type: string }).type)
  ) {
    current = (current as unknown as { expression: AstNode }).expression;
  }
  return current;
}

export function isBooleanLiteral(node: AstNode | null | undefined): boolean {
  const unwrapped = unwrapExpression(node);
  if (!unwrapped || unwrapped.type !== 'Literal') return false;
  const value = (unwrapped as unknown as { value: unknown }).value;
  return value === true || value === false;
}

function memberPropertyName(member: AstNode): string | null {
  const parts = member as unknown as MemberParts;
  const property = unwrapExpression(parts.property);
  if (!property) return null;
  if (parts.computed) {
    if (property.type !== 'Literal') return null;
    const value = (property as unknown as { value: unknown }).value;
    return typeof value === 'string' ? value : null;
  }
  return property.type === 'Identifier'
    ? (property as unknown as { name: string }).name
    : null;
}

// Property name of `x.<method>(...)` / `x['method'](...)`, or null when the
// callee is not a member expression.
export function memberCallMethod(node: AstNode): string | null {
  const callee = unwrapExpression(
    (node as unknown as { callee?: AstNode }).callee,
  );
  if (!callee || callee.type !== 'MemberExpression') return null;
  return memberPropertyName(callee);
}

// Receiver of `x.<method>(...)`, unwrapped; null for non-member callees.
export function memberCallReceiver(node: AstNode): AstNode | null {
  const callee = unwrapExpression(
    (node as unknown as { callee?: AstNode }).callee,
  );
  if (!callee || callee.type !== 'MemberExpression') return null;
  return unwrapExpression((callee as unknown as MemberParts).object);
}

function calleeName(callNode: AstNode): string | null {
  const callee = unwrapExpression(
    (callNode as unknown as { callee?: AstNode }).callee,
  );
  if (!callee) return null;
  if (callee.type === 'Identifier') {
    return (callee as unknown as { name: string }).name;
  }
  if (callee.type === 'MemberExpression') {
    return memberPropertyName(callee);
  }
  return null;
}

export function isPredicateCallee(callNode: AstNode): boolean {
  const name = calleeName(callNode);
  return name !== null && PREDICATE_CALLEE.test(name);
}

// Expressions that already evaluate to a condition: predicate-named calls,
// logical/unary/binary operators, ternaries. Plain identifiers, member
// accesses, literals, and non-predicate calls are data, not conditions -
// that distinction is what keeps `[level, search].some(Boolean)` legal.
export function isConditionShaped(node: AstNode | null | undefined): boolean {
  const current = unwrapExpression(node);
  if (!current) return false;
  switch (current.type) {
    case 'CallExpression':
      return isPredicateCallee(current);
    case 'LogicalExpression':
    case 'ConditionalExpression':
      return true;
    case 'UnaryExpression':
      return (current as unknown as { operator: string }).operator === '!';
    case 'BinaryExpression':
      return COMPARISON_OPERATORS.has(
        (current as unknown as { operator: string }).operator,
      );
    case 'AwaitExpression':
    case 'YieldExpression':
      return isConditionShaped(
        (current as unknown as { argument: AstNode }).argument,
      );
    default:
      return false;
  }
}

function isParamIdentifier(
  node: AstNode | null | undefined,
  paramName: string,
): boolean {
  const current = unwrapExpression(node);
  return (
    current?.type === 'Identifier' &&
    (current as unknown as { name: string }).name === paramName
  );
}

function isDoubleNegationOf(
  node: AstNode | null | undefined,
  paramName: string,
): boolean {
  const current = unwrapExpression(node);
  if (current?.type !== 'UnaryExpression') return false;
  if ((current as unknown as { operator: string }).operator !== '!')
    return false;
  const inner = unwrapExpression(
    (current as unknown as { argument: AstNode }).argument,
  );
  if (!inner || inner.type !== 'UnaryExpression') return false;
  if ((inner as unknown as { operator: string }).operator !== '!') return false;
  return isParamIdentifier(
    (inner as unknown as { argument: AstNode }).argument,
    paramName,
  );
}

function isBooleanCallOf(
  node: AstNode | null | undefined,
  paramName: string,
): boolean {
  const current = unwrapExpression(node);
  if (!current || current.type !== 'CallExpression') return false;
  const callee = unwrapExpression(
    (current as unknown as { callee?: AstNode }).callee,
  );
  if (
    callee?.type !== 'Identifier' ||
    (callee as unknown as { name: string }).name !== 'Boolean'
  ) {
    return false;
  }
  const args =
    (current as unknown as { arguments?: AstNode[] }).arguments ?? [];
  return args.length === 1 && isParamIdentifier(args[0], paramName);
}

function isBooleanLiteralComparison(node: AstNode, paramName: string): boolean {
  const current = unwrapExpression(node);
  if (!current || current.type !== 'BinaryExpression') return false;
  const bin = current as unknown as {
    operator: string;
    left: AstNode;
    right: AstNode;
  };
  const identityOps = new Set(['===', '==', '!==', '!=']);
  if (!identityOps.has(bin.operator)) return false;
  const leftIsParam = isParamIdentifier(bin.left, paramName);
  const rightIsParam = isParamIdentifier(bin.right, paramName);
  const other = leftIsParam ? bin.right : rightIsParam ? bin.left : null;
  if (!other || !isBooleanLiteral(other)) return false;
  const literalValue = (
    unwrapExpression(other) as unknown as { value: unknown }
  ).value;
  // `x === true`, `x !== false`, `x == true`, `x != false` are identity;
  // `x === false` / `x !== true` invert and are real predicates.
  const expectsTrue = bin.operator === '===' || bin.operator === '==';
  return (literalValue === true) === expectsTrue;
}

function singleReturnBody(body: AstNode): AstNode | null {
  if (body.type !== 'BlockStatement') return body;
  const statements = (body as unknown as { body?: AstNode[] }).body ?? [];
  if (statements.length !== 1) return null;
  const only = statements[0];
  if (!only || only.type !== 'ReturnStatement') return null;
  return (only as unknown as { argument?: AstNode | null }).argument ?? null;
}

// `Boolean`, `x => x`, `x => !!x`, `x => Boolean(x)`, `x => x === true`,
// `function (x) { return x }` - callbacks that test the element's own
// truthiness rather than applying a real predicate. On a condition set
// these are the signature of "evaluate now, decide later".
export function isBooleanIdentityCallback(
  node: AstNode | null | undefined,
): boolean {
  const current = unwrapExpression(node);
  if (!current) return false;
  if (current.type === 'Identifier') {
    return (current as unknown as { name: string }).name === 'Boolean';
  }
  if (
    current.type !== 'ArrowFunctionExpression' &&
    current.type !== 'FunctionExpression'
  ) {
    return false;
  }
  const fn = current as unknown as {
    params?: AstNode[];
    body?: AstNode;
  };
  const params = fn.params ?? [];
  const param = params[0];
  if (params.length !== 1 || !param || param.type !== 'Identifier') {
    return false;
  }
  const paramName = (param as unknown as { name: string }).name;
  const body = singleReturnBody(fn.body as AstNode);
  if (!body) return false;
  return (
    isParamIdentifier(body, paramName) ||
    isDoubleNegationOf(body, paramName) ||
    isBooleanCallOf(body, paramName) ||
    isBooleanLiteralComparison(body, paramName)
  );
}

export interface ArrayElementStats {
  total: number;
  conditions: number;
}

export function arrayElementStats(
  node: AstNode | null | undefined,
): ArrayElementStats | null {
  const current = unwrapExpression(node);
  if (!current || current.type !== 'ArrayExpression') return null;
  const elements =
    (current as unknown as { elements?: (AstNode | null)[] }).elements ?? [];
  let total = 0;
  let conditions = 0;
  for (const element of elements) {
    if (!element) continue; // sparse holes are not elements
    total += 1;
    if (element.type !== 'SpreadElement' && isConditionShaped(element)) {
      conditions += 1;
    }
  }
  return { total, conditions };
}

// A "condition set": an array literal where most elements are already
// evaluated conditions and there are at least `minElements` of them.
// `[level, search].some(Boolean)` stays legal - its elements are data.
export function isConditionSet(
  node: AstNode | null | undefined,
  minElements: number,
): boolean {
  const stats = arrayElementStats(node);
  if (!stats || stats.total === 0) return false;
  return stats.conditions >= minElements && stats.conditions * 2 >= stats.total;
}

interface ScopeReference {
  identifier: AstNode;
  resolved: {
    defs: {
      type: string;
      node: AstNode;
    }[];
    references: {
      isWrite(): boolean;
      init?: boolean;
    }[];
  } | null;
}

// Resolve `ident` to the initializer of its single variable definition,
// but only when the binding is never reassigned after initialization.
// Anything ambiguous (multiple defs, writes, non-declarator defs) returns
// null so callers treat the identifier as opaque data.
export function resolveSingleDefInit(
  ident: AstNode,
  scope: Scope.Scope,
): AstNode | null {
  let current: Scope.Scope | null = scope;
  while (current) {
    for (const reference of current.references as unknown as ScopeReference[]) {
      if (reference.identifier !== ident) continue;
      const variable = reference.resolved;
      if (!variable || variable.defs.length !== 1) return null;
      const def = variable.defs[0];
      if (!def || def.type !== 'Variable') return null;
      const declarator = def.node as unknown as {
        type: string;
        init?: AstNode | null;
      };
      if (declarator.type !== 'VariableDeclarator' || !declarator.init) {
        return null;
      }
      const reassigned = variable.references.some(
        (ref) => ref.isWrite() && !ref.init,
      );
      if (reassigned) return null;
      return declarator.init;
    }
    current = current.upper;
  }
  return null;
}

// Leaf arity a boolean dispatch stands for, for max-leaf-conditions:
// .some()/.every() over an array literal are an OR/AND over its elements,
// and .includes(true|false) searches a bag of booleans - both contribute
// their element count instead of counting as one opaque leaf. Membership
// checks with a non-boolean argument, .map() chains, and identifiers stay
// at one leaf (the new rule owns those shapes).
export function dispatchLeafCount(node: AstNode): number | null {
  const current = unwrapExpression(node);
  if (!current || current.type !== 'CallExpression') return null;
  const method = memberCallMethod(current);
  if (method !== 'some' && method !== 'every' && method !== 'includes') {
    return null;
  }
  const receiver = memberCallReceiver(current);
  const stats = arrayElementStats(receiver);
  if (!stats) return null;
  if (method === 'includes') {
    const args =
      (current as unknown as { arguments?: AstNode[] }).arguments ?? [];
    if (!args[0] || !isBooleanLiteral(args[0])) return null;
  }
  return stats.total;
}
