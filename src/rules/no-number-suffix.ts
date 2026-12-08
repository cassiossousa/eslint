// No identifier may carry a trailing numeric suffix (`foo1`, `PAGE_1`,
// `sha256`). Ordinal suffixes encode position, not meaning - name the
// binding after what it holds.
//
// Every Identifier node is checked (declarations, parameters, imports,
// object keys, member-expression properties), so names that belong to
// external shapes - `obj.v1`, `{ s3: ... }` - can still trip the rule;
// genuine exceptions go in `allow` (exact names) or `allowRegex`
// (regexes matched against the full name, e.g. `^v\\d+$`).
//
// The check is limited to JS/TS files through the `extensions` option
// (default: every extension in the recommended AST scope). JSX element
// names (JSXIdentifier) and private fields (PrivateIdentifier) are
// different node types and are not covered.

import path from 'node:path';
import type { Rule } from 'eslint';

const DEFAULT_EXTENSIONS = [
  '.cjs',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.mts',
  '.ts',
  '.tsx',
];

interface Options {
  allow?: string[];
  allowRegex?: string[];
  extensions?: string[];
}

function normalizeExtension(ext: string): string {
  const lower = ext.toLowerCase();
  return lower.startsWith('.') ? lower : `.${lower}`;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Forbid numeric suffixes in identifier names (foo1, PAGE_1, sha256) - name bindings after what they hold.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          allow: {
            type: 'array',
            items: { type: 'string' },
            description: 'Exact identifier names exempt from the check.',
          },
          allowRegex: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Regexes matched against the full identifier name to exempt it.',
          },
          extensions: {
            type: 'array',
            items: { type: 'string' },
            description:
              'File extensions the check applies to (leading dot optional).',
          },
        },
        additionalProperties: false,
      },
    ],
    // `extensions` stays out of defaultOptions on purpose: ESLint merges
    // option arrays index-by-index, so a default list would leak entries
    // into consumer-provided lists. `create` falls back to DEFAULT_EXTENSIONS.
    defaultOptions: [{ allow: [], allowRegex: [] }],
    messages: {
      numberSuffix:
        'Identifier "{{name}}" ends in a numeric suffix - rename it after what it holds.',
    },
  },
  create(context) {
    const {
      allow = [],
      allowRegex = [],
      extensions = DEFAULT_EXTENSIONS,
    } = (context.options[0] ?? {}) as Options;

    const allowedNames = new Set(allow);
    const allowedPatterns = allowRegex.map((p) => new RegExp(p));
    const allowedExtensions = new Set(extensions.map(normalizeExtension));
    const filename = context.physicalFilename ?? context.filename;
    if (!allowedExtensions.has(normalizeExtension(path.extname(filename)))) {
      return {};
    }
    return {
      Identifier(node) {
        const name = node.name;
        if (allowedNames.has(name)) return;
        if (allowedPatterns.some((re) => re.test(name))) return;
        if (/\d+$/.test(name)) {
          context.report({ node, messageId: 'numberSuffix', data: { name } });
        }
      },
    };
  },
};

export default rule;
