// Shared AST helpers that recognise environment-variable reads.
//
// Recognised sources: `process.env`, `import.meta.env`, `Bun.env` and
// `Deno.env.get()`. Both env rules build on these so they can never
// disagree about what counts as an env read.

import type { Rule } from 'eslint';

type AstNode = Rule.Node;

interface EnvRead {
  // Variable name, or `null` when the key is computed at runtime.
  name: string | null;
  // Human-readable source, e.g. `process.env`.
  source: string;
  node: AstNode;
}

interface MemberParts {
  object: AstNode;
  property: AstNode;
  computed: boolean;
}

const TRANSPARENT_WRAPPERS = new Set([
  'ChainExpression',
  'TSNonNullExpression',
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSTypeAssertion',
]);

function unwrap(node: AstNode): AstNode {
  let current = node;
  while (TRANSPARENT_WRAPPERS.has(current.type)) {
    current = (current as unknown as { expression: AstNode }).expression;
  }
  return current;
}

// Value of a string literal or an expression-free template literal, or null.
function staticString(node: AstNode | undefined | null): string | null {
  if (!node) return null;
  if (node.type === 'Literal') {
    const value = (node as unknown as { value: unknown }).value;
    return typeof value === 'string' ? value : null;
  }
  if (node.type === 'TemplateLiteral') {
    const quasi = node as unknown as {
      expressions: unknown[];
      quasis: { value: { cooked: string | null } }[];
    };
    if (quasi.expressions.length === 0) {
      return quasi.quasis[0]?.value.cooked ?? null;
    }
  }
  return null;
}

function isIdentifier(node: AstNode, name: string): boolean {
  return node.type === 'Identifier' && (node as { name: string }).name === name;
}

// Static name of a member property (`a.b`, `a["b"]`, ``a[`b`]``), or null.
function memberName(node: AstNode): string | null {
  const parts = node as unknown as MemberParts;
  const property = unwrap(parts.property);
  if (!parts.computed && property.type === 'Identifier') {
    return (property as { name: string }).name;
  }
  return staticString(property);
}

// If `node` is an env object (`process.env`, `import.meta.env`, `Bun.env`),
// returns its display name; otherwise null.
function envObjectName(node: AstNode): string | null {
  const target = unwrap(node);
  if (target.type !== 'MemberExpression' || memberName(target) !== 'env') {
    return null;
  }
  const object = unwrap((target as unknown as MemberParts).object);
  if (isIdentifier(object, 'process')) return 'process.env';
  if (isIdentifier(object, 'Bun')) return 'Bun.env';
  if (object.type === 'MetaProperty') {
    const meta = object as unknown as {
      meta: { name: string };
      property: { name: string };
    };
    if (meta.meta.name === 'import' && meta.property.name === 'meta') {
      return 'import.meta.env';
    }
  }
  return null;
}

interface ParentNode {
  type: string;
  parent?: ParentNode | null;
}

// True when `node` is the write target of an assignment, destructuring
// assignment, or `for..in` / `for..of` header.
function isAssignmentTarget(node: AstNode): boolean {
  let current = node as unknown as ParentNode;
  for (;;) {
    const parent = current.parent;
    if (!parent) return false;
    if (
      (parent.type === 'AssignmentExpression' ||
        parent.type === 'ForInStatement' ||
        parent.type === 'ForOfStatement') &&
      (parent as unknown as { left?: AstNode }).left === current
    ) {
      return true;
    }
    const isPropertyValue =
      parent.type === 'Property' &&
      (parent as unknown as { value?: AstNode }).value === current;
    const isPatternElement =
      parent.type === 'ArrayPattern' ||
      parent.type === 'ObjectPattern' ||
      parent.type === 'RestElement';
    const isAssignmentLeft =
      parent.type === 'AssignmentPattern' &&
      (parent as unknown as { left?: AstNode }).left === current;
    if (isPropertyValue || isPatternElement || isAssignmentLeft) {
      current = parent;
      continue;
    }
    return false;
  }
}

// True when the member expression is being written to or deleted rather
// than read (`process.env.X = 1`, `({ a: process.env.X } = obj)`,
// `process.env.X++`, `delete process.env.X`).
function isWrite(node: AstNode): boolean {
  const parent = (node as unknown as { parent?: ParentNode | null }).parent;
  if (!parent) return false;
  if (parent.type === 'UpdateExpression') return true;
  if (parent.type === 'UnaryExpression') {
    const op = (parent as unknown as { operator?: string }).operator;
    if (op === 'delete') return true;
  }
  return isAssignmentTarget(node);
}

// Describes the env read made by a `MemberExpression` such as
// `process.env.FOO`. Returns null when the node is not an env read.
function readFromMember(node: AstNode): EnvRead | null {
  const source = envObjectName((node as unknown as MemberParts).object);
  if (!source || isWrite(node)) return null;
  return { name: memberName(node), source, node };
}

// Describes the env reads made by destructuring an env object, e.g.
// `const { FOO, BAR: bar } = process.env`. Rest elements are skipped.
function readsFromPattern(
  pattern: AstNode,
  init: AstNode | null | undefined,
): EnvRead[] {
  const source = init ? envObjectName(init) : null;
  if (!source) return [];
  const properties =
    (pattern as unknown as { properties?: AstNode[] }).properties ?? [];
  const reads: EnvRead[] = [];
  for (const prop of properties) {
    if (prop.type !== 'Property') continue;
    const parts = prop as unknown as MemberParts & {
      key: AstNode;
    };
    const key = parts.key;
    const name = !parts.computed
      ? key.type === 'Identifier'
        ? (key as { name: string }).name
        : staticString(key)
      : staticString(key);
    reads.push({ name, source, node: key });
  }
  return reads;
}

// Describes the env read made by `Deno.env.get("FOO")`. Returns null for
// other calls.
function readFromCall(node: AstNode): EnvRead | null {
  const calleeNode = (node as unknown as { callee?: AstNode }).callee;
  if (!calleeNode) return null;
  const callee = unwrap(calleeNode);
  if (callee.type !== 'MemberExpression' || memberName(callee) !== 'get') {
    return null;
  }
  const calleeParts = callee as unknown as MemberParts;
  const object = unwrap(calleeParts.object);
  if (
    object.type !== 'MemberExpression' ||
    memberName(object) !== 'env' ||
    !isIdentifier(unwrap((object as unknown as MemberParts).object), 'Deno')
  ) {
    return null;
  }
  const args =
    (node as unknown as { arguments?: (AstNode | { type: string })[] })
      .arguments ?? [];
  const arg = args[0];
  const isSpread = arg?.type === 'SpreadElement';
  return {
    name: arg && !isSpread ? staticString(arg as AstNode) : null,
    source: 'Deno.env.get()',
    node: (arg as AstNode | undefined) ?? node,
  };
}

// Builds a rule visitor that calls `onRead` for every env read in the file.
export function envReadVisitor(
  onRead: (read: EnvRead) => void,
): Rule.RuleListener {
  return {
    MemberExpression(node) {
      const read = readFromMember(node as AstNode);
      if (read) onRead(read);
    },
    CallExpression(node) {
      const read = readFromCall(node as AstNode);
      if (read) onRead(read);
    },
    VariableDeclarator(node) {
      const declarator = node as unknown as {
        id: AstNode;
        init?: AstNode | null;
      };
      if (declarator.id.type === 'ObjectPattern') {
        readsFromPattern(declarator.id, declarator.init).forEach(onRead);
      }
    },
    AssignmentExpression(node) {
      const assignment = node as unknown as {
        left: AstNode;
        right?: AstNode;
      };
      if (assignment.left.type === 'ObjectPattern') {
        readsFromPattern(assignment.left, assignment.right).forEach(onRead);
      }
    },
    AssignmentPattern(node) {
      const pattern = node as unknown as {
        left: AstNode;
        right?: AstNode;
      };
      if (pattern.left.type === 'ObjectPattern') {
        readsFromPattern(pattern.left, pattern.right).forEach(onRead);
      }
    },
  };
}
