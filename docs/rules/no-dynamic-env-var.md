# no-dynamic-env-var

Disallow reading environment variables through computed keys.

`process.env[name]`, ``process.env[`PREFIX_${x}`]``, and
`Deno.env.get(key)` resolve the variable name at runtime, so no tool can
check them against `.env.example` - not this plugin, not any other. The
rule makes the unverifiable escape hatch explicit instead of letting it
pass silently.

Fixed-name reads (`process.env.API_URL`, `process.env["API_URL"]`,
``process.env[`API_URL`]``) are names and belong to
[`no-undeclared-env-var`](no-undeclared-env-var.md); this rule only fires
when the key cannot be statically known.

## The pattern

```ts
// fails - the name only exists at runtime
const v = process.env[name];
const w = process.env[`PREFIX_${suffix}`];
const x = Deno.env.get(key);
const { [key]: y } = process.env;
```

Passes:

```ts
const a = process.env.API_URL;
const b = process.env['STATIC_KEY'];
const c = process.env[`ALSO_STATIC`]; // no expressions in the template
const d = Deno.env.get('SESSION_SECRET');

// Writes are not reads.
process.env[key] = 'x';
delete process.env[dynamic];
```

## Options

None.

## Scope and mechanics

- Error severity in `recommended` - every rule the plugin ships is an
  error; a deliberate dynamic lookup needs a scoped
  `eslint-disable-next-line` with justification.
- Scoped to JS/TS files in the recommended config; needs a real parser.
- `import.meta.env`, `Bun.env`, `Deno.env.get()`, and destructuring with
  computed keys are covered alongside `process.env`.
- If a dynamic lookup is genuinely intended, prefer a scoped
  `eslint-disable-next-line` comment with a justification over disabling
  the rule repo-wide.
