# no-number-suffix

Forbid numeric suffixes in identifier names.

Ordinal suffixes (`foo1`, `PAGE_2`, `sha256`, `utf8`) encode position or
incidental provenance, not meaning - they rot the moment the thing they
name is reordered, split, or regenerated. Name the binding after what it
holds. The filename-level counterpart is
[`no-filename-number-suffix`](no-filename-number-suffix.md).

## The pattern

Every `Identifier` node whose name ends in digits fails:

```ts
const foo1 = 1; // fails - "foo1" ends in 1
const bar22 = 2; // fails
const PAGE_1 = 'x'; // fails
function helper3() {} // fails
obj.prop4; // fails - member-expression property is an Identifier too
const obj = { key5: 1 }; // fails - object-literal key
```

Mid-name digits are fine - only a _trailing_ run counts:

```ts
const i18n = 1; // "i18n" ends in "n"
const sha256Hash = createHash(); // digits are mid-name
const utf8String = 'x'; // ends in "g"
```

Strings, template literals, and comments are never checked - only real
identifier nodes.

## Passes

```ts
const foo = 1;
const i18n = loadI18n();
const sha256Hash = hash(input);
function formatDate(d: Date) {}
```

## Options

- `allow` - exact identifier names exempt from the check:

  ```jsonc
  { "allow": ["s3", "v4"] }
  ```

- `allowRegex` - regexes matched against the **full** identifier name.
  A name that matches is not treated as a numeric suffix. Useful for
  version- or standard-shaped names where the trailing digits are
  meaningful:

  ```jsonc
  { "allowRegex": ["^v\\d+$", "^sha\\d+$", "^utf\\d+$"] }
  ```

  With that config, `v1`, `sha256`, and `utf8` pass while `foo1` and
  `dir3` still fail. The default is `[]`: strict, nothing exempt.

- `extensions` - file extensions the check applies to (leading dot
  optional). Defaults to every JS/TS extension in the recommended AST
  scope: `.cjs .cts .js .jsx .mjs .mts .ts .tsx`. Files outside the set
  are skipped entirely:

  ```jsonc
  { "extensions": [".ts", ".tsx"] }
  ```

## Scope and mechanics

- Runs on the `Identifier` visitor, so it needs a real parser - it is
  scoped to JS/TS files in the recommended config and never sees non-JS
  files (those go through the filename rules' stub parser instead).
- The check is syntactic: it cannot tell `v2` (API version) from `v2`
  (second draft), and it flags member-expression properties and
  object-literal keys even when those names come from an external
  contract. When a numeric name is genuinely meaningful, allowlist it
  with `allow`/`allowRegex` and a justification comment.
- Not covered: JSX element names (`<Foo1 />` uses `JSXIdentifier`) and
  class private fields (`#foo1` uses `PrivateIdentifier`). Neither is an
  `Identifier` node.
- Not auto-fixable: renaming an identifier safely requires scope
  analysis across the whole project, which a single-file rule cannot do.
