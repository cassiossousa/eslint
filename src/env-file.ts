// Dotenv-file reading shared by the env rules: locate `.env.example`,
// parse declared variable names, and cache reads by file identity so a
// whole lint run parses each env file once.

import fs from 'node:fs';
import path from 'node:path';

/** Default file name looked up when the `envFile` option is not set. */
export const DEFAULT_ENV_FILE = '.env.example';

/**
 * Matches `KEY=value`, `export KEY=value`, a bare `KEY` (with optional
 * trailing `# comment`), and commented-out assignments `# KEY=value` (a
 * common way to document optional variables).
 */
const LINE =
  /^\s*(#\s*)?(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)(?:\s*(=)|(?:\s+#.*|\s*)$)/;

/**
 * Parses the text of a dotenv-style file and returns the declared variable
 * names. `KEY=value`, `export KEY=value` and a bare `KEY` declare `KEY`;
 * `# KEY=value` (commented-out assignment) also declares `KEY` so optional
 * variables stay documented without being set. Other comments, blank lines,
 * a UTF-8 BOM and CRLF endings are ignored.
 */
export function parseEnvNames(text: string): Set<string> {
  const names = new Set<string>();
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const match = LINE.exec(raw);
    if (!match) continue;
    const [, commented, name, eq] = match;
    // A comment line only counts when it looks like an assignment
    // (`# KEY=`), so prose such as "# Required" is not mistaken for a
    // variable.
    if (commented && eq !== '=') continue;
    names.add(name as string);
  }
  return names;
}

/**
 * Decodes file bytes as UTF-8, or as UTF-16 when the file starts with a
 * UTF-16 byte order mark (what `echo KEY= > .env.example` produces in
 * Windows PowerShell 5.1).
 */
function decode(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.toString('utf16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const swapped = Buffer.from(
      bytes.subarray(0, bytes.length - (bytes.length % 2)),
    ).swap16();
    return swapped.toString('utf16le');
  }
  return bytes.toString('utf8');
}

interface CacheEntry {
  ino: number;
  mtimeMs: number;
  ctimeMs: number;
  size: number;
  names: Set<string>;
}

const cache = new Map<string, CacheEntry>();

export type ReadEnvFileResult =
  { ok: true; names: Set<string> } | { ok: false; reason: string };

/**
 * Reads and parses an env file, reusing the previous result while the file
 * is unchanged.
 */
export function readEnvFile(file: string): ReadEnvFileResult {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return { ok: false, reason: 'the file does not exist' };
    }
    return {
      ok: false,
      reason: `it could not be read (${code ?? 'unknown error'})`,
    };
  }
  if (!stat.isFile()) {
    return { ok: false, reason: 'the path is not a file' };
  }

  const hit = cache.get(file);
  const timestampsMatch =
    hit !== undefined &&
    hit.mtimeMs === stat.mtimeMs &&
    hit.ctimeMs === stat.ctimeMs;
  const metadataMatch =
    hit !== undefined && hit.ino === stat.ino && hit.size === stat.size;
  if (hit && timestampsMatch && metadataMatch) {
    return { ok: true, names: hit.names };
  }
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(file);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? 'unknown error';
    return { ok: false, reason: `it could not be read (${code})` };
  }
  const names = parseEnvNames(decode(bytes));
  cache.set(file, {
    ino: stat.ino,
    mtimeMs: stat.mtimeMs,
    ctimeMs: stat.ctimeMs,
    size: stat.size,
    names,
  });
  return { ok: true, names };
}

/**
 * Finds the nearest file called `fileName`, starting in `startDir` and
 * walking up to the filesystem root.
 */
export function findEnvFile(
  startDir: string,
  fileName = DEFAULT_ENV_FILE,
): string | null {
  let dir = path.resolve(startDir);
  for (;;) {
    const candidate = path.join(dir, fileName);
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch (error) {
      // Only "not here" is expected while walking up; propagate real errors.
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
