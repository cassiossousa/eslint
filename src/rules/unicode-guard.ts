// Non-ASCII is allowed only in content positions - string literals,
// template text, regex literals, JSX text. Identifiers and comments are
// code-facing surfaces, so they must be pure ASCII: `const cassio`
// spelled with an accented a, `// <arrow> done`, and `// naive` spelled
// with a diaeresis all fail while the same name inside a string
// literal passes.
//
// Autofix folds Latin-script letters to ASCII (accented vowels -> base
// letter, sharp-s -> `ss`, l-stroke -> `l`) via NFKD decomposition plus
// a small table for letters that have no decomposition, and maps
// unambiguous symbols through a table ported from the retired
// `no-non-ascii-symbols` rule - only substitutions that cannot be
// mistaken for syntax (rightwards arrow -> `->`, em dash -> `--`,
// ellipsis -> `...`). Characters with no safe substitute -
// Cyrillic/Greek homoglyphs, CJK, quotes, emoji, content/legal glyphs -
// are reported without a fix so a human decides; silently folding a
// lookalike would hide the exact attack this rule exists to catch.
// Identifier fixes are all-or-nothing per name and the folded name
// must still be a valid identifier, so a fix can never produce syntax
// that does not parse.
//
// `.d.ts` files are skipped: declaration files are generated/contract
// surface.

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
const SPECIAL_FOLDS = new Map<string, string>([
  // Latin-1 supplement.
  ['ß', 'ss'],
  ['æ', 'ae'],
  ['œ', 'oe'],
  ['ø', 'o'],
  ['ð', 'd'],
  ['þ', 'th'],
  ['Ð', 'D'],
  ['Æ', 'AE'],
  ['Œ', 'OE'],
  ['Ø', 'O'],
  ['Þ', 'TH'],
  // Latin Extended-A.
  ['đ', 'd'],
  ['Đ', 'D'],
  ['ħ', 'h'],
  ['Ħ', 'H'],
  ['ı', 'i'],
  ['ĸ', 'k'],
  ['ł', 'l'],
  ['Ł', 'L'],
  ['ŉ', 'n'],
  ['ŋ', 'n'],
  ['Ŋ', 'N'],
  ['ŧ', 't'],
  ['Ŧ', 'T'],
  ['ƒ', 'f'],
  ['Ƒ', 'F'],
  ['ȷ', 'j'],
  ['ƀ', 'b'],
  ['Ɓ', 'B'],
  ['Ƃ', 'B'],
  ['ƃ', 'b'],
  ['Ƈ', 'C'],
  ['ƈ', 'c'],
  ['Ɗ', 'D'],
  ['Ƌ', 'd'],
  ['ƌ', 'd'],
  ['ƍ', 'd'],
  ['Ɛ', 'E'],
  ['Ɠ', 'G'],
  ['Ɣ', 'G'],
  ['Ɩ', 'I'],
  ['Ɨ', 'I'],
  ['Ƙ', 'K'],
  ['ƚ', 'l'],
  ['ƛ', 'l'],
  ['Ɯ', 'O'],
  ['Ɲ', 'N'],
  ['Ɵ', 'O'],
  ['Ƣ', 'OI'],
  ['ƣ', 'oi'],
  ['Ƥ', 'P'],
  ['ƥ', 'p'],
  ['ƫ', 't'],
  ['Ƭ', 'T'],
  ['ƭ', 't'],
  ['Ʈ', 'T'],
  ['Ʋ', 'V'],
  ['Ƴ', 'Y'],
  ['ƴ', 'y'],
  ['Ƶ', 'Z'],
  ['ƶ', 'z'],
  ['ǥ', 'g'],
  ['ǧ', 'g'],
  ['ǩ', 'k'],
  // IPA Extensions - phonetic letters with conventional ASCII spellings.
  ['ə', 'e'],
  ['ɛ', 'e'],
  ['ɪ', 'i'],
  ['ʊ', 'u'],
  ['ɔ', 'o'],
  ['ɐ', 'a'],
  ['ɒ', 'a'],
  ['ɟ', 'j'],
  ['ɡ', 'g'],
  ['ɲ', 'n'],
  ['ɳ', 'n'],
  ['ɽ', 'r'],
  ['ɖ', 'd'],
  ['ʈ', 't'],
  ['ʂ', 's'],
  ['ʐ', 'z'],
  ['ʃ', 'sh'],
  ['ʒ', 'zh'],
  ['ʋ', 'v'],
  ['ʍ', 'w'],
]);

// ASCII equivalents for unambiguous symbols, keyed by code point. Only
// mappings whose output cannot be mistaken for syntax are included:
// arrows other than U+2192, quotes, angle brackets, and comparison
// operators stay unmapped because ASCII lookalikes (`=>`, `"`, `<`, `<=`)
// can read as operators or forge markup. U+2192 -> `->` and U+00A7 -> `#`
// are inert in every position these characters can occur (comments are
// the only reachable surface - symbols cannot appear in identifiers).
const SYMBOL_FOLDS = new Map<number, string>([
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
  // Right arrow and section sign.
  [0x2192, '->'],
  [0x00a7, '#'],
  // Math operators with word-like or symbol-only ASCII forms.
  [0x00d7, 'x'],
  [0x00f7, '/'],
  [0x00b1, '+/-'],
  [0x221a, 'sqrt'],
  [0x00b0, 'deg'],
  // Mathematical brackets - square brackets cannot open syntax.
  [0x27e6, '['],
  [0x27e7, ']'],
]);

// Folds one non-ASCII letterish code point to ASCII. Returns undefined
// when no safe substitute exists.
function foldChar(ch: string): string | undefined {
  const special = SPECIAL_FOLDS.get(ch);
  if (special !== undefined) return special;
  const folded = ch.normalize('NFKD').replace(/\p{M}/gu, '');
  if (folded === '') return '';
  return ASCII_SAFE.test(folded) ? folded : undefined;
}

interface FoldResult {
  text: string;
  unmapped: string[];
}

// Resolves one non-ASCII code point: letters fold through foldChar,
// symbols through SYMBOL_FOLDS. Returns undefined when no substitute
// exists.
function foldCodePoint(ch: string): string | undefined {
  const cp = ch.codePointAt(0) as number;
  if (LETTERISH.test(ch)) return foldChar(ch);
  return SYMBOL_FOLDS.get(cp);
}

// Folds every non-ASCII code point; ASCII characters pass through
// untouched. unmapped collects code points with no substitute - any entry
// makes the node unfixable so a partial fold never ships.
function foldText(text: string): FoldResult {
  let out = '';
  const unmapped = new Set<string>();
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number;
    if (cp <= 0x7e) {
      out += ch;
      continue;
    }
    const folded = foldCodePoint(ch);
    if (folded === undefined) {
      unmapped.add(ch);
      out += ch;
    } else {
      out += folded;
    }
  }
  return { text: out, unmapped: [...unmapped] };
}

function hasNonAscii(text: string): boolean {
  for (const ch of text) {
    if ((ch.codePointAt(0) as number) > 0x7e) return true;
  }
  return false;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require ASCII in identifiers and comments - fold accented letters and safe symbols to ASCII equivalents; leave all characters free in string literals and other content positions.',
    },
    fixable: 'code',
    schema: [],
    messages: {
      nonAsciiIdentifier:
        'Identifier "{{name}}" contains non-ASCII characters - use the ASCII form "{{replacement}}".',
      unfixableIdentifier:
        'Identifier "{{name}}" contains non-ASCII characters with no ASCII equivalent ({{chars}}) - rename it manually.',
      nonAsciiComment:
        'Comment contains non-ASCII characters - they are replaced with ASCII equivalents.',
      unfixableComment:
        'Comment contains non-ASCII characters with no ASCII equivalent ({{chars}}) - rewrite the comment in ASCII.',
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;

    if (context.physicalFilename?.endsWith('.d.ts')) {
      return {};
    }

    function checkName(name: string, node: NameCarrier, nameOffset = 0) {
      const { loc, range } = node;
      if (!loc || !range || !hasNonAscii(name)) return;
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
      if (!loc || !range || !hasNonAscii(comment.value)) return;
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
