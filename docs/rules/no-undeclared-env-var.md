# no-undeclared-env-var

Require every environment variable the code reads to be listed in
`.env.example`.

An env read that is not declared anywhere is either a typo (the app reads
`PROD_API_URL` but the file declares `PRO_API_URL`) or an undocumented
requirement a fresh checkout cannot satisfy. This rule makes the
declaration file the single source of truth for what the code may read.

Reads are recognised on `process.env`, `import.meta.env`, `Bun.env`, and
`Deno.env.get()` - as member access (`process.env.API_URL`), destructuring
(`const { API_URL } = process.env`), and calls. Writes
(`process.env.X = 1`, `delete process.env.X`) are not reads and are not
flagged. Computed keys (`process.env[name]`) are skipped here - they are
the job of [`no-dynamic-env-var`](no-dynamic-env-var.md).

## The pattern

```ts
const url = process.env.API_URL; // fails when API_URL is not in .env.example
const { PORT } = process.env; // fails when PORT is not declared
const key = Deno.env.get('SESSION_SECRET'); // fails when undeclared
```

Passes:

```ts
// .env.example contains API_URL=
const url = process.env.API_URL;

// NODE_ENV is always allowed, whatever the file declares.
const env = process.env.NODE_ENV;

// Vite defines these on import.meta.env by itself - no declaration needed.
const dev = import.meta.env.DEV;
const mode = import.meta.env.MODE;
```

## How declarations are found

By default the rule walks up from the linted file's directory looking for
the nearest `.env.example` (stopping at the filesystem root). Each file
parsed once per lint run. A line declares a name when it looks like:

- `KEY=value` or `export KEY=value`
- a bare `KEY` (optionally with a trailing comment)
- a commented-out assignment `# KEY=value` - the documented way to keep an
  optional variable discoverable without setting it

Other comments, blank lines, BOMs and CRLF endings are ignored.

If no `.env.example` exists above the file, the rule reports a setup
error on the first env read instead of silently passing. An unreadable
env file is reported the same way.

## Options

- `envFile` - a path (or array of paths) to declaration file(s), resolved
  from ESLint's working directory. Names merge across files. Overrides
  discovery entirely:

  ```jsonc
  { "envFile": [".env.example", ".env.ci.example"] }
  ```

- `allow` - extra names accepted without a declaration. An entry ending
  in `*` matches by prefix:

  ```jsonc
  { "allow": ["CI_*", "GITHUB_TOKEN"] }
  ```

  Use this for variables injected by the platform at runtime (CI secrets,
  hosting-provider env) that cannot live in a committed example file.
  `NODE_ENV` is always allowed and needs no entry.

## Scope and mechanics

- Scoped to JS/TS files in the recommended config; needs a real parser.
- `import.meta.env` reads additionally allow `MODE`, `BASE_URL`, `PROD`,
  `DEV`, `SSR` - the names Vite (and compatibles) define themselves.
- The rule is syntactic: it trusts `.env.example` as the declaration
  source and cannot verify a declared variable is actually set at
  runtime.
- Not auto-fixable: adding the `KEY=` line is a one-line edit, but the
  rule cannot know which file should declare it.
