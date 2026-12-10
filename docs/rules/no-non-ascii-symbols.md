# no-non-ascii-symbols

Forbid non-ASCII punctuation and symbols in source.

Printable ASCII, tab/LF/CR, and Unicode letters, numbers, and combining
marks stay allowed - pt-BR accents (`Cássio`), CJK ideographs, and
combining sequences are fine. Everything else is a violation: typographic
dashes, curly quotes, ellipses, arrows, math symbols, emoji, currency and
legal glyphs, and invisible format characters.

The rule scans raw source text - comments, string literals, and JSX text
included - so the check cannot be dodged by moving a character into a
comment. This mirrors the dev-standards `check-ascii` gate it replaces:
a per-file count ratchet does not fit ESLint's model, but a per-character
location + autofix table does.

`.d.ts` files are skipped (generated/contract surface), and non-JS files
never reach the rule - the recommended config parses them with a stub.

## Autofix

Characters with a known ASCII equivalent are auto-fixed (`--fix`). The
built-in table only contains mappings whose output **cannot be mistaken
for syntax** - ESLint's autofix contract requires a fix to never change
how the file parses. That rules out the obvious-looking substitutions:

- Arrows (`←`, `↑`, `↓`, `⇒`, ...) - `<-`, `=>`, `<=` are
  operator-lookalikes (and `-->`/`<!--` are live comment syntax). The one
  exception is `→` -> `->`: it cannot appear in raw code position, so the
  ASCII form is inert wherever it can occur.
- Quotes (`“”`, `‘’`, `«»`, ...) - a straight quote can terminate the
  surrounding string literal early.
- Angle brackets (`⟨⟩`) - `<` opens JSX elements.
- Comparison operators (`≠`, `≤`, `≥`, `≈`) - `!=`, `<=`, `>=`, `~=` are
  operator-lookalikes.

What stays mapped:

| Input                                       | Output    |
| ------------------------------------------- | --------- |
| ` `, ` `, `U+2000`-`U+200A`, ` `, ` `, `　` | space     |
| `​`, `­`                                    | (deleted) |
| `‐`-`‒`, `–`, `−`                           | `-`       |
| `—`, `―`                                    | `--`      |
| `…`                                         | `...`     |
| `•`, `⁃`, `◦`                               | `-`       |
| `∙`                                         | `*`       |
| `⁄`, `∕`                                    | `/`       |
| `→`                                         | `->`      |
| `§`                                         | `-`       |
| `×`                                         | `x`       |
| `÷`                                         | `/`       |
| `±`                                         | `+/-`     |
| `√`                                         | `sqrt`    |
| `°`                                         | `deg`     |
| `⟦`                                         | `[`       |
| `⟧`                                         | `]`       |

Everything else - arrows other than `→`, quotes, angle brackets,
comparison operators, content and legal symbols (`©`, `®`, `™`), emoji,
currency, CJK and fullwidth brackets - is reported as an error with
**no autofix**. Fix by
hand, or add a scoped `replacements`/`allow` entry if your files
legitimately need the character.

## Options

```jsonc
// eslint.config.ts
'@cassioss/no-non-ascii-symbols': [
  'error',
  {
    // Exempt code points entirely - literal char or U+XXXX notation.
    allow: ['©', 'U+2B50'],
    // Per-key overrides merged over the built-in table.
    replacements: { '§': 'section', 'U+00A9': '(c)' },
  },
]
```

- `allow` - code points exempt from reporting. Entries are a literal
  single-code-point string (`'©'`) or code-point notation (`'U+00A9'`,
  `'U+1F600'`). Anything else throws a config error.
- `replacements` - object keyed by literal char or `U+XXXX` notation;
  values are merged over the defaults per key. A consumer key wins over
  the built-in mapping for that character. Replacement values must
  themselves be violation-free - a mapping to another banned character
  throws a config error (prevents `--fix` loops). There is no way to
  remove a default mapping; use `allow` for that.

Consumer overrides are where syntax-lookalike substitutions belong: a
repo that has decided `->` is acceptable in its comments can map `→` to
it per scope, keeping the unsafe default out of the shipped table.

## Fails (error)

```ts
// em dash in a comment - autofix rewrites to `--`
// see docs - section two

const range = '2024 → 2025'; // autofix -> '2024 -> 2025'
const s = '© 2026'; // unmapped - manual error, no fix
const t = '⭐'; // unmapped - manual error, no fix
```

## Passes

```ts
const name = 'Cássio dos Santos Sousa'; // accented letters allowed
const s = '日本語'; // Unicode letters allowed
```

`.d.ts` files skip the check entirely.

## Notes

- Reports are per violating code point at its exact location; surrogate
  pairs (emoji) are reported once per code point. Grapheme clusters are
  not analyzed - map or allow per code point.
- Fixes replace raw source ranges, so they apply inside comments, strings,
  and JSX text alike - the same surface the check-ascii gate scanned.
- The rule only sees files ESLint lints. Non-JS files get the stub parser
  and are never checked, matching the gate's JS/TS-only scope.
