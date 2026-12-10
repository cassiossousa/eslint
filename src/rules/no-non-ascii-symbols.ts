// No non-ASCII punctuation or symbol may appear in source. Printable ASCII,
// tab/LF/CR, and Unicode letters/numbers/combining marks stay allowed (pt-BR
// accents, CJK ideographs); typographic dashes, curly quotes, emoji, and
// other symbols must be written as ASCII equivalents so diffs, greps, and
// reviews stay unambiguous across tools and fonts.
//
// The violation predicate mirrors the dev-standards `check-ascii` gate this
// rule replaces: a per-file count ratchet does not fit ESLint's model, but a
// per-character autofix table does. Every violation is reported at its exact
// location; characters present in the replacement table are auto-fixed,
// everything else is a manual error.
//
// Options:
//   allow:         code points exempt from reporting entirely - a literal
//                  character ('©') or code-point notation ('U+00A9').
//   replacements:  per-key overrides merged over the built-in table, so a
//                  consumer can map a character differently (or to '') for
//                  its scope. There is no "unmap a default" - use `allow`.
//
// The rule scans raw source text (comments, strings, JSX text included),
// matching the gate it replaces. `.d.ts` files are skipped: declaration
// files are generated/contract surface. Non-JS files never reach this rule -
// the recommended config gives them a stub parser.

import type { Rule } from 'eslint';

// Unicode letters, numbers, and combining marks are allowed outside ASCII
// (accents, CJK ideographs, etc.); every other non-ASCII code point is not.
const LETTERISH = /[\p{L}\p{N}\p{M}]/u;

function isViolation(ch: string): boolean {
  const cp = ch.codePointAt(0) as number;
  if (cp < 0x20) return cp !== 0x09 && cp !== 0x0a && cp !== 0x0d;
  if (cp <= 0x7e) return false;
  return !LETTERISH.test(ch);
}

function hasViolation(text: string): boolean {
  for (const ch of text) {
    if (isViolation(ch)) return true;
  }
  return false;
}

// Built-in ASCII equivalents for unambiguous typography, keyed by escaped
// code point so the table itself stays pure ASCII. Only mappings whose
// output cannot be mistaken for syntax are included: arrows, quotes,
// angle brackets, and comparison operators stay unmapped because ASCII
// lookalikes (`->`, `"`, `<`, `<=`) can terminate strings, open JSX
// elements, or read as operators. Content and legal symbols
// (© ® ™ §), emoji, currency, and ambiguous glyphs are unmapped for the
// same reason - manual errors unless a consumer adds its own mapping.
const DEFAULT_REPLACEMENTS: ReadonlyArray<readonly [number, string]> = [
  // Spaces and invisible format characters.
  [0x00a0, ' '],
  [0x1680, ' '],
  [0x2000, ' '],
  [0x2001, ' '],
  [0x2002, ' '],
  [0x2003, ' '],
  [0x2004, ' '],
  [0x2005, ' '],
  [0x2006, ' '],
  [0x2007, ' '],
  [0x2008, ' '],
  [0x2009, ' '],
  [0x200a, ' '],
  [0x202f, ' '],
  [0x205f, ' '],
  [0x3000, ' '],
  [0x200b, ''],
  [0x00ad, ''],
  // Dashes and hyphens.
  [0x2010, '-'],
  [0x2011, '-'],
  [0x2012, '-'],
  [0x2013, '-'],
  [0x2014, '--'],
  [0x2015, '--'],
  [0x2212, '-'],
  // Ellipsis and bullets.
  [0x2026, '...'],
  [0x2022, '-'],
  [0x2043, '-'],
  [0x25e6, '-'],
  [0x2219, '*'],
  // Fraction and division slashes.
  [0x2044, '/'],
  [0x2215, '/'],
  // Right arrow and section sign: `->` and `-` are inert in every position
  // these characters can occur (strings, comments, JSX text) - they cannot
  // appear in raw code position, so no syntax can be forged.
  [0x2192, '->'],
  [0x00a7, '-'],
  // Math operators with word-like or symbol-only ASCII forms.
  [0x00d7, 'x'],
  [0x00f7, '/'],
  [0x00b1, '+/-'],
  [0x221a, 'sqrt'],
  [0x00b0, 'deg'],
  // Mathematical brackets - square brackets cannot open syntax.
  [0x27e6, '['],
  [0x27e7, ']'],
];

const CODE_POINT_PATTERN = /^U\+([0-9A-Fa-f]{4,6})$/;

// Accepts a literal single-code-point string or 'U+XXXX'/'U+XXXXXX'
// notation; returns the code point, or null when the entry is not exactly
// one code point.
function toCodePoint(entry: string): number | null {
  const notation = CODE_POINT_PATTERN.exec(entry);
  if (notation) {
    const cp = Number.parseInt(notation[1] as string, 16);
    return cp >= 0 && cp <= 0x10ffff ? cp : null;
  }
  const chars = [...entry];
  return chars.length === 1
    ? ((chars[0] as string).codePointAt(0) ?? null)
    : null;
}

interface Options {
  allow?: string[];
  replacements?: Record<string, string>;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Forbid non-ASCII punctuation and symbols in source - keep diffs, greps, and reviews unambiguous with ASCII equivalents.',
    },
    fixable: 'code',
    schema: [
      {
        type: 'object',
        properties: {
          allow: {
            type: 'array',
            items: { type: 'string', minLength: 1 },
            description:
              'Code points exempt from the check: a literal character or U+XXXX notation.',
          },
          replacements: {
            type: 'object',
            additionalProperties: { type: 'string' },
            description:
              'Per-key overrides merged over the built-in replacement table (literal char or U+XXXX key).',
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    messages: {
      nonAsciiSymbol:
        'Non-ASCII symbol {{char}} (U+{{codePoint}}) is not allowed - replace it with an ASCII equivalent or configure a replacement.',
      nonAsciiSymbolFixed:
        'Non-ASCII symbol {{char}} (U+{{codePoint}}) is not allowed - autofix replaces it with {{replacement}}.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const sourceCode = context.sourceCode;

    if (context.physicalFilename?.endsWith('.d.ts')) {
      return {};
    }

    const allowed = new Set<number>();
    for (const entry of options.allow ?? []) {
      const cp = toCodePoint(entry);
      if (cp === null) {
        throw new Error(
          `@cassioss/no-non-ascii-symbols: "allow" entries must be a single character or U+XXXX code point, got ${JSON.stringify(entry)}.`,
        );
      }
      allowed.add(cp);
    }

    const replacements = new Map<number, string>();
    for (const [cp, replacement] of DEFAULT_REPLACEMENTS) {
      replacements.set(cp, replacement);
    }
    for (const [key, replacement] of Object.entries(
      options.replacements ?? {},
    )) {
      const cp = toCodePoint(key);
      if (cp === null) {
        throw new Error(
          `@cassioss/no-non-ascii-symbols: "replacements" keys must be a single character or U+XXXX code point, got ${JSON.stringify(key)}.`,
        );
      }
      if (hasViolation(replacement)) {
        throw new Error(
          `@cassioss/no-non-ascii-symbols: replacement for U+${cp.toString(16).toUpperCase()} must itself be ASCII-safe, got ${JSON.stringify(replacement)}.`,
        );
      }
      replacements.set(cp, replacement);
    }

    return {
      Program() {
        const text = sourceCode.text;
        let index = 0;
        for (const ch of text) {
          const start = index;
          index += ch.length;
          if (!isViolation(ch)) continue;
          const cp = ch.codePointAt(0) as number;
          if (allowed.has(cp)) continue;
          const codePoint = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
          const replacement = replacements.get(cp);
          const loc = {
            start: sourceCode.getLocFromIndex(start),
            end: sourceCode.getLocFromIndex(index),
          };
          if (replacement === undefined) {
            context.report({
              loc,
              messageId: 'nonAsciiSymbol',
              data: { char: ch, codePoint },
            });
          } else {
            context.report({
              loc,
              messageId: 'nonAsciiSymbolFixed',
              data: { char: ch, codePoint, replacement },
              fix: (fixer) =>
                fixer.replaceTextRange([start, index], replacement),
            });
          }
        }
      },
    };
  },
};

export default rule;
