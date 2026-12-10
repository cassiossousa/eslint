// Non-ASCII letters, numbers, and combining marks are allowed only in
// content positions - string literals, template text, regex literals, JSX
// text. Identifiers and comments are code-facing surfaces, so they must be
// ASCII: `const cássio` and `// cássio` both fail. This complements
// `no-non-ascii-symbols`, which owns every non-letterish symbol (dashes,
// arrows, emoji) everywhere including strings - this rule never touches
// those, so the two rules partition the Unicode space without overlap.
//
// Autofix folds Latin-script letters to ASCII (`á` -> `a`, `ß` -> `ss`,
// `ł` -> `l`) via NFKD decomposition plus a small table for letters that
// have no decomposition (ß, æ, œ, ø, đ, ł, IPA extensions, ...). Characters
// with no reasonable ASCII substitute - Cyrillic/Greek homoglyphs, CJK,
// rare scripts - are reported without a fix so a human decides; silently
// folding a lookalike would hide the exact attack this rule exists to
// catch. Identifier fixes are all-or-nothing per name and the folded name
// must still be a valid identifier, so a fix can never produce syntax that
// does not parse.
//
// `.d.ts` files are skipped like `no-non-ascii-symbols`: declaration files
// are generated/contract surface.

import type { Rule } from 'eslint';

const LETTERISH = /[\p{L}\p{N}\p{M}]/u;
const ASCII_SAFE = /^[\x20-\x7e]*$/;
const IDENTIFIER_SAFE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

// Minimal shape shared by every node this rule reports on. Reports go
// through `loc` + `range` rather than `node` so JSXIdentifier (which is
// not part of Rule.Node) and comment tokens are handled identically.
interface Locatable {
  loc?:
    | {
        start: { line: number; column: number };
        end: { line: number; column: number };
      }
    | null
    | undefined;
  range?: [number, number] | undefined;
}

interface NameCarrier extends Locatable {
  name: string;
}

// Latin-script letters with no canonical/compatibility decomposition.
// Everything else folds through NFKD + combining-mark stripping, which
// covers all accented vowels, ligatures, fullwidth forms, and enclosed
// numerics. Non-Latin scripts (Cyrillic, Greek, CJK, ...) are deliberately
// absent: no substitute is reasonable, so they stay manual errors.
const SPECIAL_FOLDS: Record<string, string> = {
  // Latin-1 supplement.
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ð: 'd',
  þ: 'th',
  Ð: 'D',
  Æ: 'AE',
  Œ: 'OE',
  Ø: 'O',
  Þ: 'TH',
  // Latin Extended-A.
  đ: 'd',
  Đ: 'D',
  ħ: 'h',
  Ħ: 'H',
  ı: 'i',
  ĸ: 'k',
  ł: 'l',
  Ł: 'L',
  ŉ: 'n',
  ŋ: 'n',
  Ŋ: 'N',
  ŧ: 't',
  Ŧ: 'T',
  ƒ: 'f',
  Ƒ: 'F',
  ȷ: 'j',
  ƀ: 'b',
  Ɓ: 'B',
  Ƃ: 'B',
  ƃ: 'b',
  Ƈ: 'C',
  ƈ: 'c',
  Ɗ: 'D',
  Ƌ: 'd',
  ƌ: 'd',
  ƍ: 'd',
  Ɛ: 'E',
  Ɠ: 'G',
  Ɣ: 'G',
  Ɩ: 'I',
  Ɨ: 'I',
  Ƙ: 'K',
  ƚ: 'l',
  ƛ: 'l',
  Ɯ: 'O',
  Ɲ: 'N',
  Ɵ: 'O',
  Ƣ: 'OI',
  ƣ: 'oi',
  Ƥ: 'P',
  ƥ: 'p',
  ƫ: 't',
  Ƭ: 'T',
  ƭ: 't',
  Ʈ: 'T',
  Ʋ: 'V',
  Ƴ: 'Y',
  ƴ: 'y',
  Ƶ: 'Z',
  ƶ: 'z',
  ǥ: 'g',
  ǧ: 'g',
  ǩ: 'k',
  // IPA Extensions - phonetic letters with conventional ASCII spellings.
  ə: 'e',
  ɛ: 'e',
  ɪ: 'i',
  ʊ: 'u',
  ɔ: 'o',
  ɐ: 'a',
  ɒ: 'a',
  ɟ: 'j',
  ɡ: 'g',
  ɲ: 'n',
  ɳ: 'n',
  ɽ: 'r',
  ɖ: 'd',
  ʈ: 't',
  ʂ: 's',
  ʐ: 'z',
  ʃ: 'sh',
  ʒ: 'zh',
  ʋ: 'v',
  ʍ: 'w',
};

// Folds one non-ASCII letterish code point to ASCII. Returns undefined
// when no safe substitute exists.
function foldChar(ch: string): string | undefined {
  const special = SPECIAL_FOLDS[ch];
  if (special !== undefined) return special;
  const folded = ch.normalize('NFKD').replace(/\p{M}/gu, '');
  if (folded === '') return '';
  return ASCII_SAFE.test(folded) ? folded : undefined;
}

interface FoldResult {
  text: string;
  unmapped: string[];
}

// Folds every non-ASCII letterish code point; other characters (ASCII,
// symbols owned by no-non-ascii-symbols) pass through untouched. unmapped
// collects code points with no substitute - any entry makes the node
// unfixable so a partial fold never ships.
function foldText(text: string): FoldResult {
  let out = '';
  const unmapped = new Set<string>();
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number;
    if (cp <= 0x7e || !LETTERISH.test(ch)) {
      out += ch;
      continue;
    }
    const folded = foldChar(ch);
    if (folded === undefined) {
      unmapped.add(ch);
      out += ch;
    } else {
      out += folded;
    }
  }
  return { text: out, unmapped: [...unmapped] };
}

function hasNonAsciiLetterish(text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number;
    if (cp > 0x7e && LETTERISH.test(ch)) return true;
  }
  return false;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require ASCII in identifiers and comments - fold accented Latin letters to ASCII equivalents; leave letters free in string literals and other content positions.',
    },
    fixable: 'code',
    schema: [],
    messages: {
      nonAsciiIdentifier:
        'Identifier "{{name}}" contains non-ASCII letters - use the ASCII form "{{replacement}}".',
      unfixableIdentifier:
        'Identifier "{{name}}" contains non-ASCII letters with no ASCII equivalent ({{chars}}) - rename it manually.',
      nonAsciiComment:
        'Comment contains non-ASCII letters - they are replaced with ASCII equivalents.',
      unfixableComment:
        'Comment contains non-ASCII letters with no ASCII equivalent ({{chars}}) - rewrite the comment in ASCII.',
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;

    if (context.physicalFilename?.endsWith('.d.ts')) {
      return {};
    }

    function checkName(name: string, node: NameCarrier, nameOffset = 0) {
      const { loc, range } = node;
      if (!loc || !range || !hasNonAsciiLetterish(name)) return;
      const { text, unmapped } = foldText(name);
      const fixable =
        unmapped.length === 0 && text !== name && IDENTIFIER_SAFE.test(text);
      if (fixable) {
        context.report({
          loc,
          messageId: 'nonAsciiIdentifier',
          data: { name, replacement: text },
          fix: (fixer) =>
            fixer.replaceTextRange([range[0] + nameOffset, range[1]], text),
        });
      } else {
        context.report({
          loc,
          messageId: 'unfixableIdentifier',
          data: { name, chars: unmapped.join(' ') || name },
        });
      }
    }

    function checkComment(
      comment: Locatable & { type: string; value: string },
    ) {
      const { loc, range } = comment;
      if (!loc || !range || !hasNonAsciiLetterish(comment.value)) return;
      const { text, unmapped } = foldText(comment.value);
      const fixable = unmapped.length === 0 && text !== comment.value;
      if (!fixable) {
        context.report({
          loc,
          messageId: 'unfixableComment',
          data: { chars: unmapped.join(' ') || comment.value },
        });
        return;
      }
      // Replace only the inner text: every comment delimiter is exactly two
      // UTF-16 units ('//', '/*', '#!'), and Block comments add '*/'.
      const isBlock = comment.type === 'Block';
      const start = range[0] + 2;
      const end = range[1] - (isBlock ? 2 : 0);
      context.report({
        loc,
        messageId: 'nonAsciiComment',
        fix: (fixer) => fixer.replaceTextRange([start, end], text),
      });
    }

    return {
      Identifier(node) {
        checkName(node.name, node);
      },
      // JSXIdentifier is not part of Rule.Node's union, so the visitor
      // param is typed as Rule.Node and narrowed by `name` instead.
      JSXIdentifier(node: Rule.Node) {
        if (!('name' in node) || typeof node.name !== 'string') return;
        checkName(node.name, node);
      },
      PrivateIdentifier(node) {
        // PrivateIdentifier ranges include the leading '#'; the name
        // starts one UTF-16 unit later.
        checkName(node.name, node, 1);
      },
      Program() {
        for (const comment of sourceCode.getAllComments()) {
          checkComment(comment);
        }
      },
    };
  },
};

export default rule;
