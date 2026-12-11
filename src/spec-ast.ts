// Shared AST helpers for the spec-file rules
// (no-unasserted-actions). Everything here is syntactic - no type
// information, no scope analysis - so the rules stay parser-agnostic
// across Jest and Vitest shapes.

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

function nodeArguments(node: AstNode): AstNode[] {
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

function isAstNode(value: unknown): value is AstNode {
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
