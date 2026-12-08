import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_ENV_FILE,
  findEnvFile,
  parseEnvNames,
  readEnvFile,
} from './env-file';

const roots: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-file-'));
  roots.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of roots) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('parseEnvNames', () => {
  it('collects KEY=value, export KEY=value, and bare KEY lines', () => {
    const names = parseEnvNames(
      [
        'API_URL=https://x',
        'export PORT=3000',
        'BARE_KEY',
        'TRAILING_COMMENT=value # note',
        'SPACED = value',
      ].join('\n'),
    );
    expect(names).toEqual(
      new Set(['API_URL', 'BARE_KEY', 'PORT', 'SPACED', 'TRAILING_COMMENT']),
    );
  });

  it('treats commented-out assignments as declarations but not prose', () => {
    const names = parseEnvNames(
      ['# OPTIONAL=1', '# just a comment', '# KEY_WITHOUT_EQ', 'REAL=1'].join(
        '\n',
      ),
    );
    // `# KEY_WITHOUT_EQ` has no `=`, so it is prose, not a declaration.
    expect(names).toEqual(new Set(['OPTIONAL', 'REAL']));
  });

  it('ignores blank lines, prose comments, BOM and CRLF endings', () => {
    const names = parseEnvNames(
      '\uFEFF\r\n# Required vars\r\n\r\nA=1\r\n# B=2\r\n',
    );
    expect(names).toEqual(new Set(['A', 'B']));
  });

  it('accepts dots, dashes and digits inside names', () => {
    const names = parseEnvNames('vite.app.name=x\nMY-VAR_2=y\n');
    expect(names).toEqual(new Set(['MY-VAR_2', 'vite.app.name']));
  });
});

describe('readEnvFile', () => {
  it('reads and parses a file', () => {
    const dir = tempDir();
    const file = path.join(dir, '.env.example');
    fs.writeFileSync(file, 'A=1\nB=2\n');
    const result = readEnvFile(file);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.names).toEqual(new Set(['A', 'B']));
  });

  it('decodes UTF-16LE files written by Windows PowerShell', () => {
    const dir = tempDir();
    const file = path.join(dir, 'utf16le.env');
    const body = Buffer.from('UTF16_KEY=value\n', 'utf16le');
    fs.writeFileSync(file, Buffer.concat([Buffer.from([0xff, 0xfe]), body]));
    const result = readEnvFile(file);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.names.has('UTF16_KEY')).toBe(true);
  });

  it('decodes UTF-16BE files', () => {
    const dir = tempDir();
    const file = path.join(dir, 'utf16be.env');
    // Node has no utf16be encoder: write LE then swap bytes to BE.
    const be = Buffer.from('BE_KEY=value\n', 'utf16le').swap16();
    fs.writeFileSync(file, Buffer.concat([Buffer.from([0xfe, 0xff]), be]));
    const result = readEnvFile(file);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.names.has('BE_KEY')).toBe(true);
  });

  it('returns the cached result while the file is unchanged', () => {
    const dir = tempDir();
    const file = path.join(dir, '.env.example');
    fs.writeFileSync(file, 'CACHED=1\n');
    const first = readEnvFile(file);
    const second = readEnvFile(file);
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) {
      // Same Set instance proves the stat-keyed cache hit.
      expect(second.names).toBe(first.names);
    }
  });

  it('re-reads after the file changes', () => {
    const dir = tempDir();
    const file = path.join(dir, '.env.example');
    fs.writeFileSync(file, 'V1=1\n');
    const first = readEnvFile(file);
    // Different size guarantees a different cache key.
    fs.writeFileSync(file, 'V1=1\nV2=2\n');
    const second = readEnvFile(file);
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(second.names.has('V2')).toBe(true);
      expect(second.names).not.toBe(first.names);
    }
  });

  it('reports missing files and non-file paths', () => {
    const dir = tempDir();
    const missing = readEnvFile(path.join(dir, 'nope.env'));
    expect(missing).toEqual({ ok: false, reason: 'the file does not exist' });
    const asDir = readEnvFile(dir);
    expect(asDir).toEqual({ ok: false, reason: 'the path is not a file' });
  });
});

describe('findEnvFile', () => {
  it('finds the file in the start directory', () => {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, DEFAULT_ENV_FILE), 'X=1\n');
    expect(findEnvFile(dir)).toBe(path.join(dir, DEFAULT_ENV_FILE));
  });

  it('walks up from nested directories', () => {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, DEFAULT_ENV_FILE), 'X=1\n');
    const nested = path.join(dir, 'a', 'b', 'c');
    fs.mkdirSync(nested, { recursive: true });
    expect(findEnvFile(nested)).toBe(path.join(dir, DEFAULT_ENV_FILE));
  });

  it('honors a custom file name', () => {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, 'custom.env'), 'X=1\n');
    expect(findEnvFile(dir, 'custom.env')).toBe(path.join(dir, 'custom.env'));
    expect(findEnvFile(dir)).toBeNull();
  });

  it('returns null when nothing matches up to the filesystem root', () => {
    const dir = tempDir();
    expect(findEnvFile(dir, 'definitely-not-here-9f3a.env')).toBeNull();
  });
});
