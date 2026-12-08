# no-filename-number-suffix

Forbid numeric suffixes in file and directory names.

Ordinal suffixes (`Batch1`, `part2`, `v3`, `2024`) encode position, not
meaning - they rot the moment the artifact is reordered, split, or
regenerated. Name the artifact after what it contains.

Renamed from `no-numeric-suffix` in v0.0.4; the identifier-level
counterpart is [`no-number-suffix`](no-number-suffix.md).

The rule checks the **repo-relative path** of every linted file: the file
name itself AND every parent directory segment.

## The pattern

A path segment fails when any of its dot-separated parts ends in digits:

- `jobsBatch1.ts` - part `jobsBatch1` ends in `1`
- `foo1.spec.ts` - part `foo1` ends in `1` (the `.spec` does not save it)
- `data.2024.json` - part `2024` is all digits
- `hooks.v1.json` - part `v1` ends in `1`
- `v2/helpers.ts` - directory segment `v2` fails even though the file is clean
- `archive/part10/data.csv` - `part10` fails

Mid-name digits are fine - only a _trailing_ run on a dot-part counts:

- `i18n.ts` - `i18n` ends in `n`
- `jobsBatch.ts` - no trailing digits
- `vite.config.ts` - `config` ends in `g`
- `.github/workflows` - `.github` splits to empty + `github`

All of the failing examples above fail **by default**. Version- or
date-shaped parts (`v1`, `2024`) can be exempted per scope with the
`allowRegex` option - see Options.

## Fails (error)

```
apps/web/src/jobsBatch1.ts
apps/web/src/foo1.spec.ts
apps/x/data.2024.json
apps/x/v2/helpers.ts          <- the DIRECTORY is the violation
scripts/v3/run.mjs
docs/guide2.md
```

## Passes

```
apps/web/src/jobsBatch.ts
apps/web/src/i18n/index.ts
apps/web/src/vite.config.ts
packages/ui/src/components/Button.tsx
scripts/check-tree.mjs
```

## Options

Two independent exemption mechanisms, both per config scope:

- `allow` - repo-relative paths (exact match) or `dir/` prefixes to
  exempt entirely:

  ```jsonc
  { "allow": [".github/hooks.v1.json", ".agents/hills/"] }
  ```

  `.agents/hills/anything-2026.md` passes via the prefix;
  `.agents/skills/foo1.md` does not.

- `allowRegex` - regexes matched against each offending dot-part.
  A part that matches is not treated as a numeric suffix. Useful when a
  trailing number is genuinely a version or date rather than an ordinal:

  ```jsonc
  { "allowRegex": ["^v\\d+$", "^\\d{4}$"] }
  ```

  With that config, `hooks.v1.json` (part `v1`), `data.2024.json`
  (part `2024`), and `v2/helpers.ts` (dir `v2`) all pass - while
  `jobsBatch1.ts` and `dir3/` still fail. The default is `[]`: strict,
  nothing exempt.

## Scope and mechanics

- `files: ['**']` in the recommended config - every linted file is
  checked, JS or not. (`**/*` does not match nested paths in flat
  config.)
- Non-JS files (`.md`, `.json`, images, ...) are covered via the
  `non-js-stub-parser` config block the plugin ships: an empty-Program
  parser lets filename rules see them without parse errors.
- The path is relativized against the lint working directory; files
  outside it are skipped.
- The check is purely syntactic - it cannot tell `v2` (version) from
  `v2` (second draft). When a numeric name is genuinely meaningful,
  allowlist it with a justification comment.
