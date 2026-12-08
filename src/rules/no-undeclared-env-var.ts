// Every env var the code reads must be declared in `.env.example` (or the
// file named by the `envFile` option). Reads come from `process.env`,
// `import.meta.env`, `Bun.env` and `Deno.env.get()` - member access,
// destructuring, and calls. Undeclared reads are reported once per file;
// a missing/unreadable env file is a setup error reported on the first
// read instead.
//
// `NODE_ENV` is always allowed, and `import.meta.env` additionally allows
// the names Vite defines itself (MODE, BASE_URL, PROD, DEV, SSR).
// Computed keys (`process.env[name]`) are the job of
// `no-dynamic-env-var`.
//
// Ported from eslint-plugin-env-example (`no-undeclared-env`), renamed
// and adapted to this plugin's flat-config shape.

import path from 'node:path';
import type { Rule } from 'eslint';
import { envReadVisitor } from '../env-access';
import { DEFAULT_ENV_FILE, findEnvFile, readEnvFile } from '../env-file';

/** Names that are always allowed, whatever the source. */
const ALWAYS_ALLOWED = ['NODE_ENV'];

/** Names Vite (and compatible tools) define on `import.meta.env` by themselves. */
const IMPORT_META_BUILTINS = ['MODE', 'BASE_URL', 'PROD', 'DEV', 'SSR'];

interface Options {
  envFile?: string | string[];
  allow?: string[];
}

interface Declared {
  names: Set<string>;
  label: string;
}

// Turns the `allow` list into a matcher. Entries ending in `*` match by
// prefix, e.g. `"npm_*"`.
function makeAllowMatcher(allow: string[]): (name: string) => boolean {
  const exact = new Set(allow.filter((entry) => !entry.endsWith('*')));
  const prefixes = allow
    .filter((entry) => entry.endsWith('*'))
    .map((entry) => entry.slice(0, -1));
  return (name) =>
    exact.has(name) || prefixes.some((prefix) => name.startsWith(prefix));
}

// Formats a path for messages: relative to the working directory when
// that is shorter.
function displayPath(cwd: string, file: string): string {
  const relative = path.relative(cwd, file);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative)
    ? relative
    : file;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require every environment variable the code reads to be listed in .env.example.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          envFile: {
            description:
              "Env file(s) to read, resolved from ESLint's working directory. Defaults to the nearest .env.example above the linted file.",
            anyOf: [
              { type: 'string', minLength: 1 },
              {
                type: 'array',
                items: { type: 'string', minLength: 1 },
                minItems: 1,
              },
            ],
          },
          allow: {
            description:
              'Extra names accepted without a declaration. A trailing * matches any suffix, e.g. "npm_*".',
            type: 'array',
            items: { type: 'string', minLength: 1 },
            uniqueItems: true,
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    messages: {
      undeclared:
        '"{{name}}" is read from {{source}} but is not listed in {{file}}. Add a line "{{name}}=" to {{file}}, or add "{{name}}" to this rule\'s "allow" option.',
      noEnvFile:
        'No {{fileName}} found in "{{dir}}" or any folder above it, so {{source}} reads cannot be checked. Create {{fileName}} in your project root listing each variable (e.g. "API_URL="), or set this rule\'s "envFile" option.',
      unreadableDiscoveredEnvFile:
        'Could not read env file "{{file}}": {{reason}}.',
      unreadableEnvFile:
        'Could not use env file "{{file}}" from the "envFile" option: {{reason}}. Relative paths are resolved from "{{cwd}}"; fix the path or create the file.',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const cwd = context.cwd;
    const isAllowed = makeAllowMatcher([
      ...ALWAYS_ALLOWED,
      ...(options.allow ?? []),
    ]);
    const isImportMetaBuiltin = makeAllowMatcher(IMPORT_META_BUILTINS);

    // Declared names plus a label for messages, or null once a setup
    // problem has been reported (so it is reported once per file, not once
    // per read).
    let declared: Declared | null | undefined;
    let setupReported = false;

    // Loads the declared names on first use. Reports a setup problem on
    // `node` if the env file cannot be found or read.
    function load(node: Rule.Node, source: string): Declared | null {
      if (declared !== undefined) return declared;

      if (options.envFile !== undefined) {
        const files = Array.isArray(options.envFile)
          ? options.envFile
          : [options.envFile];
        const names = new Set<string>();
        for (const file of files) {
          const absolute = path.resolve(cwd, file);
          const result = readEnvFile(absolute);
          if (!result.ok) {
            if (!setupReported) {
              context.report({
                node,
                messageId: 'unreadableEnvFile',
                data: { file, reason: result.reason, cwd },
              });
              setupReported = true;
            }
            declared = null;
            return declared;
          }
          for (const name of result.names) names.add(name);
        }
        declared = { names, label: files.join(', ') };
        return declared;
      }

      const filename = context.physicalFilename || context.filename;
      const startDir =
        !filename || filename === '<input>' || filename === '<text>'
          ? cwd
          : path.dirname(path.resolve(cwd, filename));
      const found = findEnvFile(startDir);
      if (!found) {
        context.report({
          node,
          messageId: 'noEnvFile',
          data: { fileName: DEFAULT_ENV_FILE, dir: startDir, source },
        });
        setupReported = true;
        declared = null;
        return declared;
      }
      const result = readEnvFile(found);
      if (!result.ok) {
        context.report({
          node,
          messageId: 'unreadableDiscoveredEnvFile',
          data: { file: displayPath(cwd, found), reason: result.reason },
        });
        setupReported = true;
        declared = null;
        return declared;
      }
      declared = { names: result.names, label: displayPath(cwd, found) };
      return declared;
    }

    return envReadVisitor(({ name, source, node }) => {
      // Computed keys are the job of the `no-dynamic-env-var` rule.
      if (name === null || isAllowed(name)) return;
      if (source === 'import.meta.env' && isImportMetaBuiltin(name)) return;
      const env = load(node, source);
      if (!env || env.names.has(name)) return;
      context.report({
        node,
        messageId: 'undeclared',
        data: { name, source, file: env.label },
      });
    });
  },
};

export default rule;
