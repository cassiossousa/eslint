// Flags production-module exports whose leading comment marks them as
// existing for specs/tests. The classic shape:
//
//   /** @public - exported for specs; read/written via getX/setX. */
//   export const SETTINGS_KEY = 'app.settings';
//
// Widening a module's public surface so a spec can poke internals
// (storage keys, private constants, helper types) is test-only API
// debt: the spec now depends on an implementation detail that nothing
// in production uses, and the "@public" annotation lies about the
// contract. Specs should drive the real public functions (saveSettings,
// setActiveFill) or keep test constants inside testkit/ fixtures.
//
// Detection is comment-based and file-scoped: only exports in
// non-test files are inspected (spec/test/testkit/e2e paths are
// skipped - helpers there legitimately exist for other specs), and only
// when a leading comment matches the marker pattern. The rule cannot
// see whether an export has zero non-test importers - that needs an
// import graph a per-file lint rule does not have; the JSDoc marker is
// the deterministic signal agents actually leave behind.
//
// Options: `markers` (regex sources replacing the default marker
// patterns).

import type { Rule } from 'eslint';

import type { AstNode } from '../spec-ast';

const DEFAULT_MARKERS = [
  // "exported for specs", "used by tests", "in spec files"
  '\\b(?:for|in|by|used\\s+by)\\s+(?:specs?|tests?)\\b',
  // "spec-only", "test only", "spec_only"
  '\\b(?:spec|test)[-_ ]?only\\b',
];

// Paths whose exports legitimately exist for other specs - helpers,
// fixtures, mocks, and the specs themselves.
const TEST_PATH =
  /(?:^|[/\\])(?:tests?|testkit|__tests__|e2e|mocks?)(?:[/\\]|$)|\.(?:spec|test)\.[cm]?[jt]sx?$/i;

interface Options {
  markers?: string[];
}

function compileMarkers(sources: string[]): RegExp[] {
  return sources.map((source) => new RegExp(source, 'i'));
}

function isTestFilePath(filename: string): boolean {
  const normalized = filename.replace(/\\/g, '/');
  return (
    TEST_PATH.test(normalized) ||
    /\.(?:spec|test)\.[cm]?[jt]sx?$/.test(normalized)
  );
}

function exportNames(node: AstNode): string {
  const declaration = (node as unknown as { declaration?: AstNode | null })
    .declaration;
  if (declaration != null) {
    if (declaration.type === 'VariableDeclaration') {
      const declarations = (
        declaration as unknown as { declarations?: AstNode[] }
      ).declarations;
      if (Array.isArray(declarations)) {
        const names = declarations
          .map((decl) => {
            const id = (decl as unknown as { id?: AstNode }).id;
            return id !== undefined && id.type === 'Identifier'
              ? (id as { name: string }).name
              : null;
          })
          .filter((name): name is string => name !== null);
        if (names.length > 0) return names.join(', ');
      }
    }
    if (
      declaration.type === 'FunctionDeclaration' ||
      declaration.type === 'ClassDeclaration'
    ) {
      const id = (declaration as unknown as { id?: AstNode }).id;
      if (id !== undefined && id.type === 'Identifier') {
        return (id as { name: string }).name;
      }
    }
    if (declaration.type === 'Identifier') {
      return (declaration as { name: string }).name;
    }
    // export default <expression> - declaration is the expression itself.
    return 'default';
  }
  const specifiers = (node as unknown as { specifiers?: AstNode[] }).specifiers;
  if (Array.isArray(specifiers) && specifiers.length > 0) {
    return specifiers
      .map((spec) => {
        const parts = spec as unknown as {
          exported?: AstNode;
          local?: AstNode;
        };
        const exported = parts.exported ?? parts.local;
        return exported !== undefined && exported.type === 'Identifier'
          ? (exported as { name: string }).name
          : null;
      })
      .filter((name): name is string => name !== null)
      .join(', ');
  }
  return 'unknown';
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Flag production exports annotated as existing for specs/tests - test-only surface should stay private behind the real public API.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          markers: {
            type: 'array',
            items: { type: 'string' },
            description: 'Regex sources for test-only markers.',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    messages: {
      testOnlyExport:
        'Export "{{name}}" is annotated as existing for specs/tests. Keep it private and let specs drive the public API, or move the constant into a test fixture.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const markers = compileMarkers(options.markers ?? DEFAULT_MARKERS);
    const filename = context.physicalFilename ?? context.filename ?? '';
    if (isTestFilePath(filename)) {
      return {};
    }
    const { sourceCode } = context;

    function check(node: AstNode): void {
      const comments = sourceCode.getCommentsBefore(node);
      const hit = comments.find((comment) =>
        markers.some((marker) => marker.test(comment.value)),
      );
      if (hit === undefined) return;
      context.report({
        node,
        messageId: 'testOnlyExport',
        data: { name: exportNames(node) },
      });
    }

    return {
      ExportNamedDeclaration: check,
      ExportDefaultDeclaration: check,
    };
  },
};

export default rule;
