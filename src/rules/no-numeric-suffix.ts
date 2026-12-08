// No path segment may carry a dot-part that ends in a bare number
// (`jobsBatch1.ts`, `data.2024.json`, `v2/`). Ordinal suffixes encode
// position, not meaning - name the artifact after what it contains.
// Legitimate exceptions go in the `allow` option (repo-relative paths or
// `dir/` prefixes) or `allowPatterns` (regexes matched against the
// offending dot-part, e.g. `^v\\d+$` for real version names).
//
// The check runs on the repo-relative path of every linted file, so it
// covers both the file's own name and every parent directory segment.
// The rule never inspects the AST, so the stub parser lets it cover
// non-JS files too.

import path from 'node:path';
import type { Rule } from 'eslint';

// Any dot-separated part of a segment ending in digits is a numeric suffix:
// 'jobsBatch1' -> match, 'hooks.v1.json' -> 'v1' matches, 'foo1.spec.ts' ->
// 'foo1' matches. Mid-name digits like 'i18n' are fine - only a trailing run
// on a part counts.
function hasNumericSuffix(segment: string, allowed: RegExp[]): boolean {
  return segment
    .split('.')
    .some((part) => /\d+$/.test(part) && !allowed.some((re) => re.test(part)));
}

function isAllowlisted(relPath: string, allow: string[]): boolean {
  return allow.some((entry) =>
    entry.endsWith('/') ? relPath.startsWith(entry) : relPath === entry,
  );
}

interface Options {
  allow?: string[];
  allowPatterns?: string[];
}

// Repo-relative path with '/' separators, or null when the file sits outside
// the lint cwd (e.g. absolute --stdin filenames on another drive) - rules
// only meaningfully gate paths inside the project tree.
function repoRelativePath(context: Rule.RuleContext): string | null {
  const filename = context.physicalFilename ?? context.filename;
  const cwd = context.cwd ?? process.cwd();
  const rel = path.relative(cwd, filename).split(path.sep).join('/');
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Forbid numeric suffixes in file and directory names (jobsBatch1.ts, v2/, data.2024.json) - name artifacts after what they contain.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          allow: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Repo-relative paths or `dir/` prefixes exempt from the check.',
          },
          allowPatterns: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Regexes matched against offending dot-parts to exempt them.',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ allow: [], allowPatterns: [] }],
    messages: {
      numericSuffix:
        'Numeric-suffix path segment "{{segment}}" in "{{path}}" is not allowed - rename the artifact after what it contains.',
    },
  },
  create(context) {
    const { allow = [], allowPatterns = [] } = (context.options[0] ??
      {}) as Options;
    const allowedParts = allowPatterns.map((p) => new RegExp(p));
    return {
      Program(node) {
        const rel = repoRelativePath(context);
        if (rel === null || isAllowlisted(rel, allow)) return;
        const segment = rel
          .split('/')
          .find((s) => hasNumericSuffix(s, allowedParts));
        if (segment) {
          context.report({
            node,
            messageId: 'numericSuffix',
            data: { path: rel, segment },
          });
        }
      },
    };
  },
};

export default rule;
