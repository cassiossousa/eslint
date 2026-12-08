// Bans inline lint-suppression comments (disable directives and the
// ts-ignore family). The check runs over AST comments rather than raw
// lines - string literals containing suppression text can no longer
// false-positive because they are not comments.
//
// Options: `allow` names built-in patterns to permit (e.g. a repo that
// still needs the ts-expect-error directive during migration can drop
// just that one); `extra` adds literal substrings to ban (e.g. a custom
// directive like `eslint-suppress`).

import type { Rule } from 'eslint';

const DEFAULT_PATTERNS = [
  'eslint-disable',
  'oxlint-disable',
  'biome-ignore',
  'prettier-ignore',
  '@ts-ignore',
  '@ts-expect-error',
  '@ts-nocheck',
] as const;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface Options {
  allow?: string[];
  extra?: string[];
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Forbid lint/type suppression comments (eslint-disable, @ts-ignore, biome-ignore, ...) - fix the code instead of silencing rules.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          allow: {
            type: 'array',
            items: { type: 'string' },
            description: 'Built-in suppression patterns to permit.',
          },
          extra: {
            type: 'array',
            items: { type: 'string' },
            description: 'Additional literal substrings to ban.',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    messages: {
      suppression:
        'Suppression comment "{{match}}" is forbidden - fix the code, do not silence rules.',
    },
  },
  create(context) {
    const { allow = [], extra = [] } = (context.options[0] ?? {}) as Options;
    const banned = [
      ...DEFAULT_PATTERNS.filter((p) => !allow.includes(p)),
      ...extra,
    ];
    if (banned.length === 0) return {};
    const suppression = new RegExp(banned.map(escapeRegExp).join('|'));
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const match = suppression.exec(comment.value);
          if (match && comment.loc) {
            context.report({
              // Report at column -1 (displayed as 0): disable directives
              // suppress problems at or after their own position, so a
              // report anchored on the comment would be silenced by the very
              // comment it flags - including bare block disables and
              // same-line disables, which disable every rule.
              loc: {
                start: { line: comment.loc.start.line, column: -1 },
                end: comment.loc.end,
              },
              messageId: 'suppression',
              data: { match: match[0] },
            });
          }
        }
      },
    };
  },
};

export default rule;
