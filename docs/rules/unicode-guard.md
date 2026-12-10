# unicode-guard

Require pure ASCII in identifiers and comments.

Non-ASCII is only allowed in **content positions** - string literals,
template text, regex literals, JSX text. Code-facing surfaces must be
pure ASCII:

```ts
const cássio = 1;        // error - autofix -> const cassio = 1
// ação → done §        // error - autofix -> // acao -> done -
const name = 'Cássio →'; // passes - strings are content
const r = /pr[óo]ximo/;  // passes - regexes are content
const el = <p>Olá</p>;   // passes - JSX text is content
```

This is the single Unicode gate: every non-ASCII code point outside
content positions is a violation, covering accented letters, symbols,
dashes, arrows, emoji, and invisible format characters alike.

## Autofix

Two substitution paths, both restricted to outputs that **cannot be
mistaken for syntax** (ESLint's autofix contract):

**Latin letters** fold to ASCII via NFKD decomposition plus a special
table for letters that have no decomposition:

| Input                         | Output                        |
| ----------------------------- | ----------------------------- |
| `á é í ó ú â ê ô ã õ ü ç ñ ÿ` | `a e i o u a e o a o u c n y` |
| `ß`                           | `ss`                          |
| `æ œ`                         | `ae oe`                       |
| `ø đ ð ł þ ħ ı`               | `o d d l th h i`              |
| `ﬁ ﬂ`                         | `fi fl`                       |
| fullwidth `ｆｏｏ`            | `foo`                         |
| enclosed `①`                  | `1`                           |
| IPA `ə ɛ ɔ ʊ ɡ ʃ`             | `e e o u g sh`                |

NFD input (`e` + combining acute) folds identically to NFC.

**Symbols** map through a table of unambiguous typography:

| Input                        | Output    |
| ---------------------------- | --------- |
| ` `, `U+2000`-`U+200A`, `　` | space     |
| `​`, `­`                     | (deleted) |
| `‐`-`‒`, `–`, `−`            | `-`       |
| `—`, `―`                     | `--`      |
| `…`                          | `...`     |
| `•`, `⁃`, `◦`                | `-`       |
| `∙`                          | `*`       |
| `⁄`, `∕`                     | `/`       |
| `→`                          | `->`      |
| `§`                          | `-`       |
| `×`                          | `x`       |
| `÷`                          | `/`       |
| `±`                          | `+/-`     |
| `√`                          | `sqrt`    |
| `°`                          | `deg`     |
| `⟦`                          | `[`       |
| `⟧`                          | `]`       |

Everything else is reported **without a fix**: Cyrillic and Greek
homoglyphs (`сassio` with Cyrillic `с`), CJK ideographs, quotes
(`“”` can terminate a string), other arrows (`=>`, `<=` are
operator-lookalikes), `⟨⟩` (JSX openers), comparison operators, emoji,
currency and legal glyphs (`©`, `®`, `™`), and invisible format
characters with meaning (ZWNJ/ZWJ in identifiers). Rename or rewrite by
hand - silently folding a lookalike would hide the attack this rule
exists to catch. An identifier whose fold would not produce a valid
identifier name is likewise reported without a fix.

Identifier fixes are all-or-nothing per name and every occurrence folds
identically, so declaration and references stay consistent within a
file. Two caveats remain: a fold can collide with an existing ASCII name
in the same scope (`const café` + `const cafe`), and references reached
through string literals (`obj['cássio']`) are not renamed - strings are
content and pass by design. Review `--fix` diffs on repos that actually
use non-ASCII identifiers.

## Options

None. The rule takes no options; scope it per `files` block or disable
it where a directory legitimately needs non-ASCII identifiers (rare -
i18n content belongs in string literals, which always pass).

## Fails (error)

```ts
const ação = compute(); // -> const acao = compute();
obj.naïve; // -> obj.naive;
class Repo {
  #cássio = 1;
} // -> #cassio
// Construção → módulo §      // -> // Construcao -> modulo -
const сassio = 1; // Cyrillic с - error, NO autofix
// shipped 🎉                  // emoji - error, NO autofix
```

## Passes

```ts
const name = 'Cássio dos Santos Sousa → § 🎉';
const greeting = `olá, ${name}`;
const pattern = /pr[óo]ximo/i;
const el = <h1>Competências Técnicas</h1>;
```

`.d.ts` files skip the check entirely (generated/contract surface), and
non-JS files never reach the rule - the recommended config parses them
with a stub.

## Notes

- Reports are per identifier or per comment, not per character; the fix
  replaces the whole node's inner text.
- Only `Identifier`, `JSXIdentifier`, `PrivateIdentifier`, and comment
  tokens are examined - that is the entire non-content surface, so no
  position classification is needed.
- Identifier names that are part of external contracts (published API
  surfaces, serialized keys) should be renamed deliberately, not by
  `--fix` alone - the rule cannot see cross-file string references.
