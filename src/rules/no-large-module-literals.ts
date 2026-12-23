// Flags module-level array/object literals above `maxElements` (default
// 15) - giant inline data belongs in a data file, generated artifact, or
// typed fixture where it stops inflating review diffs and bypassing
// content gates. Ported from the dev-standards `check-data-literals`
// gate: only declarations sitting directly on `Program` count
// (function/block-nested literals are exempt), initializers unwrap
// through `as`/`satisfies`/parens/non-null wrappers, and arrays count
// `elements` while objects count `properties`. Exempt surfaces
// (locales, /data/, mocks, generated, testkit) are expressed through
// standard ESLint `files` scoping, not rule options.

import type { Rule } from 'eslint';

const DEFAULT_MAX_ELEMENTS = 15;

// Expression wrappers that hide the literal without changing what it
// is - TS parsers emit these around `as const`/`satisfies` inits.
const UNWRAP_TYPES = new Set([
  'TSAsExpression',
  'TSTypeAssertion',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'ChainExpression',
]);

type AstNode = Rule.Node & { type: string };

function unwrapInit(node: AstNode | null | undefined): AstNode | null {
  let current = node ?? null;
  for (
    let depth = 0;
    depth < 8 && current !== null && UNWRAP_TYPES.has(current.type);
    depth += 1
  ) {
    current =
      (current as unknown as { expression?: AstNode }).expression ?? null;
  }
  return current;
}

function literalElementCount(node: AstNode | null): number {
  if (node === null) return 0;
  if (node.type === 'ArrayExpression') {
    return (node as unknown as { elements: unknown[] }).elements.length;
  }
  if (node.type === 'ObjectExpression') {
    return (node as unknown as { properties: unknown[] }).properties.length;
  }
  return 0;
}

interface Options {
  maxElements?: number;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow module-level array/object literals with more than maxElements entries - large inline data belongs in a data file or fixture.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          maxElements: {
            type: 'integer',
            minimum: 1,
            description:
              'Maximum allowed elements/properties in a module-level literal (default 15).',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    messages: {
      largeLiteral:
        'Module-level literal "{{name}}" has {{count}} element(s) (max {{max}}) - move the data to a data file, generated artifact, or typed fixture.',
    },
  },
  create(context) {
    const { maxElements = DEFAULT_MAX_ELEMENTS } = (context.options[0] ??
      {}) as Options;
    const sourceCode = context.sourceCode;

    function checkDeclaration(declaration: AstNode) {
      const declarations = (
        declaration as unknown as {
          declarations?: {
            id: AstNode;
            init?: AstNode | null;
          }[];
        }
      ).declarations;
      if (!Array.isArray(declarations)) return;
      for (const declarator of declarations) {
        const count = literalElementCount(unwrapInit(declarator.init));
        if (count <= maxElements) continue;
        const name =
          declarator.id.type === 'Identifier'
            ? declarator.id.name
            : sourceCode.getText(declarator.id);
        context.report({
          node: declarator.id as Rule.Node,
          messageId: 'largeLiteral',
          data: {
            name,
            count: String(count),
            max: String(maxElements),
          },
        });
      }
    }

    return {
      Program(node) {
        // Only statements directly on Program count - anything nested in
        // a function/block is exempt by construction. `export const`
        // arrives wrapped in ExportNamedDeclaration.
        for (const statement of (node as unknown as { body: AstNode[] }).body) {
          if (statement.type === 'VariableDeclaration') {
            checkDeclaration(statement);
          } else if (
            statement.type === 'ExportNamedDeclaration' &&
            (statement as unknown as { declaration?: AstNode }).declaration
              ?.type === 'VariableDeclaration'
          ) {
            checkDeclaration(
              (statement as unknown as { declaration: AstNode }).declaration,
            );
          }
        }
      },
    };
  },
};

export default rule;
