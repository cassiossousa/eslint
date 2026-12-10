# unicode-guard

Require ASCII in identifiers and comments.

Non-ASCII **letters, numbers, and combining marks** are only allowed in
content positions - string literals, template text, regex literals, JSX
text. Code-facing surfaces must be ASCII:

```ts
const cássio = 1; // error - autofix -> const cassio = 1
// ação necessária        // error - autofix -> // acao necessaria
const name = 'Cássio';   // passes - strings are content
const r = /pr[óo]ximo/;  // passes - regexes are content
const el = <p>Olá</p>;   // passes - JSX text is content
```

This complements [`no-non-ascii-symbols`](no-non-ascii-symbols.md), which
owns every non-letterish symbol (dashes, arrows, quotes, emoji) in every
position including strings. The two rules partition Unicode: symbols are
always `no-non-ascii-symbols`' job; letters/numbers/marks are
`unicode-guard`'s job outside content positions. A comment containing both
an accent and an arrow gets one report from each rule.

## Autofix

Latin-script letters fold to ASCII via NFKD decomposition plus a small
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

Characters with **no reasonable ASCII substitute are reported without a
fix**: Cyrillic and Greek homoglyphs (`сassio` with Cyrillic `с`), CJK
ideographs, and other non-Latin scripts. Silently folding a lookalike
would hide the attack this rule exists to catch - rename by hand. An
identifier whose fold would not produce a valid identifier name (e.g. a
name starting with a digit after folding) is likewise reported without a
fix.

Identifier fixes are all-or-nothing per name and every occurrence folds
identically, so declaration and references stay consistent within a file.
Two caveats remain: a fold can collide with an existing ASCII name in the
same scope (`const café` + `const cafe`), and references reached through
string literals (`obj['cássio']`) are not renamed - strings are content
and pass by design. Review `--fix` diffs on repos that actually use
non-ASCII identifiers.

## Options

None. The rule takes no options; scope it per `files` block or disable it
where a directory legitimately needs non-ASCII identifiers (rare - i18n
content belongs in string literals, which always pass).

## Fails (error)

```ts
const ação = compute(); // -> const acao = compute();
obj.naïve; // -> obj.naive;
class Repo {
  #cássio = 1;
} // -> #cassio
// Construção do módulo     // -> // Construcao do modulo
const сassio = 1; // Cyrillic с - error, NO autofix
```

## Passes

```ts
const name = 'Cássio dos Santos Sousa';
const greeting = `olá, ${name}`;
const pattern = /pr[óo]ximo/i;
const el = <h1>Competências Técnicas</h1>;
```

`.d.ts` files skip the check entirely (generated/contract surface), and
non-JS files never reach the rule - the recommended config parses them
with a stub.

## Notes

- Reports are per identifier or per comment, not per character; the fix
  replaces the whole node's text.
- Only non-ASCII `\p{L}\p{N}\p{M}` characters are examined. Other
  non-ASCII code points in comments (symbols, format characters) belong
  to `no-non-ascii-symbols`; in identifiers they cannot legally appear.
- Identifier names that are part of external contracts (published API
  surfaces, serialized keys) should be renamed deliberately, not by
  `--fix` alone - the rule cannot see cross-file string references.
