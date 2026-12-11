// Shared AST helpers for the spec-file theater rules
// (no-presence-only-tests, no-unasserted-actions, no-duplicate-assertions,
// no-dom-method-spies, no-test-only-exports). Everything here is
// syntactic - no type information, no scope analysis - so the rules stay
// parser-agnostic across Jest and Vitest shapes.

import type { Rule } from 'eslint';

export type AstNode = Rule.Node;

export const DEFAULT_TEST_FUNCTIONS = ['it', 'test'];

export interface MemberParts {
  object?: AstNode;
  property?: AstNode;
  computed?: boolean;
}

export interface CallParts {
  callee?: AstNode;
  arguments?: unknown;
}

export function memberParts(node: AstNode): MemberParts {
  return node as unknown as MemberParts;
}

export function callParts(node: AstNode): CallParts {
  return node as unknown as CallParts;
}

export function nodeArguments(node: AstNode): AstNode[] {
  const args = callParts(node).arguments;
  return Array.isArray(args) ? (args as AstNode[]) : [];
}

export function propertyName(member: AstNode): string | null {
  const parts = memberParts(member);
  const property = parts.property;
  if (parts.computed === true || property === undefined) return null;
  if (property.type !== 'Identifier') return null;
  return property.name;
}

export function isCalleeNamed(
  node: AstNode | undefined,
  names: ReadonlySet<string>,
) {
  return (
    node !== undefined &&
    node.type === 'Identifier' &&
    names.has((node as { name: string }).name)
  );
}

export function isIdentifierNamed(
  node: AstNode | undefined,
  name: string,
): boolean {
  return (
    node !== undefined &&
    node.type === 'Identifier' &&
    (node as { name: string }).name === name
  );
}

export function isExpectCall(node: AstNode | undefined): boolean {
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

export function testCallback(node: AstNode): AstNode | null {
  const args = nodeArguments(node);
  const last = args[args.length - 1];
  return isFunctionNode(last) ? (last as AstNode) : null;
}

/**
 * True when `node` declares a test block: `it(...)`, `it.skip(...)`,
 * `it.each(...)(...)`, or any configured testFunctions name.
 */
export function isTestCall(node: AstNode, testFunctions: ReadonlySet<string>) {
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

export function testName(node: AstNode): string | null {
  const first = nodeArguments(node)[0] as
    { type?: string; value?: unknown } | undefined;
  return first !== undefined &&
    first.type === 'Literal' &&
    typeof first.value === 'string'
    ? first.value
    : null;
}

// String literal or no-substitution template (`'X'`, `"X"`, `` `X` ``).
export function stringLiteral(node: AstNode | undefined): string | null {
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

// Static name of an object key: Identifier (`{ name: ... }`) or string
// Literal (`{ 'name': ... }`); anything else is not statically known.
export function staticKeyName(key: AstNode | undefined): string | null {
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

// Expression wrappers that hide an inner node without changing what it
// resolves to - await carries `.argument`, the rest `.expression`.
const UNWRAP_EXPRESSION_TYPES = new Set([
  'AwaitExpression',
  'TSAsExpression',
  'TSTypeAssertion',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'ChainExpression',
]);

export function unwrapExpression(
  node: AstNode | undefined,
): AstNode | undefined {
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

export function isAstNode(value: unknown): value is AstNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { type?: unknown }).type === 'string'
  );
}

/**
 * Depth-first walk over `root` using ESLint visitor keys. Nested test
 * calls (it/test and configured aliases) are not descended into, so a
 * rule scanning one test block never sees assertions belonging to a
 * nested block.
 */
export function walkSpecBlock(
  root: AstNode,
  visitorKeys: Readonly<Record<string, string[]>>,
  testFunctions: ReadonlySet<string>,
  visit: (node: AstNode) => void,
): void {
  const walk = (node: AstNode): void => {
    if (node !== root && isTestCall(node, testFunctions)) return;
    visit(node);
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
}
