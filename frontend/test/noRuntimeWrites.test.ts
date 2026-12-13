import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Vercel's filesystem is read-only at request time. The home page of #148 wrote
// public/feed.xml and the sitemap while rendering; every render of that deployment
// still throws EROFS (Sentry SPORTSDATAVERSE-WEB-2, 4,000+ events). #153 moved both
// files to static route handlers. This scan keeps file writes out of shipped code:
// app, lib, components and the root entry files. Build-time scripts/ may write.
const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCAN = ['app', 'lib', 'components', 'instrumentation.ts', 'instrumentation-client.ts', 'proxy.ts', 'next.config.ts'];

// node:fs / fs/promises calls that change the filesystem (the Sync twins too).
const WRITERS = new Set(['writeFile', 'appendFile', 'mkdir', 'mkdtemp', 'createWriteStream', 'copyFile', 'cp', 'rename', 'rm', 'rmdir', 'unlink', 'truncate', 'ftruncate', 'symlink', 'link', 'writev', 'write', 'utimes', 'chmod', 'chown']);
const isWriter = (name: string) => WRITERS.has(name.replace(/Sync$/, ''));
const FS_IMPORT = /import\s+(?:type\s+)?([\w*\s{},]+?)\s+from\s+["'](?:node:)?fs(?:\/promises)?["']/g;

/** The fs writers a source file imports or calls through an fs namespace. */
export function fsWrites(src: string): string[] {
  const found: string[] = [];
  for (const [, clause] of src.matchAll(FS_IMPORT)) {
    const named = clause.match(/\{([^}]*)\}/)?.[1] ?? '';
    for (const spec of named.split(',')) {
      const name = spec.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0];
      if (name && isWriter(name)) found.push(name);
    }
    // default or namespace binding: `import fs from`, `import * as fsp from`, `import fs, { x } from`
    const binding = clause.replace(/\{[^}]*\}/, '').replace(/\*\s*as\s+/, '').replace(/,/g, ' ').trim();
    if (binding) {
      for (const [, name] of src.matchAll(new RegExp(`\\b${binding}\\.(?:promises\\.)?(\\w+)\\s*\\(`, 'g'))) {
        if (isWriter(name)) found.push(name);
      }
    }
  }
  return found;
}

function files(rel: string): string[] {
  const abs = path.join(frontendRoot, rel);
  if (!fs.existsSync(abs)) return [];
  if (fs.statSync(abs).isFile()) return [abs];
  return fs.readdirSync(abs, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|tsx|js|mjs)$/.test(f) && !f.split(path.sep).includes('node_modules'))
    .map((f) => path.join(abs, f));
}

test('no shipped code writes to the filesystem (read-only on Vercel)', () => {
  const scanned = SCAN.flatMap(files);
  assert.ok(scanned.length > 50, `scanned only ${scanned.length} files`);
  const writers = scanned
    .map((f) => [path.relative(frontendRoot, f), fsWrites(fs.readFileSync(f, 'utf8'))] as const)
    .filter(([, w]) => w.length);
  assert.deepEqual(writers, []);
});

test('the scan catches the #148 write and its cousins, and lets reads through', () => {
  assert.deepEqual(fsWrites(`import { readFileSync, writeFileSync } from "fs";`), ['writeFileSync']);
  assert.deepEqual(fsWrites(`import { writeFileSync as w } from 'node:fs';`), ['writeFileSync']);
  assert.deepEqual(fsWrites(`import { rm, unlink } from "node:fs/promises";`), ['rm', 'unlink']);
  assert.deepEqual(fsWrites(`import fs from "node:fs";\nfs.mkdirSync(d); fs.promises.rename(a, b);`), ['mkdirSync', 'rename']);
  assert.deepEqual(fsWrites(`import * as fsp from "fs/promises";\nawait fsp.cp(a, b);`), ['cp']);
  assert.deepEqual(fsWrites(`import fs, { readFileSync } from "node:fs";\nfs.appendFileSync(p, x);`), ['appendFileSync']);
  assert.deepEqual(fsWrites(`import { readFile } from "node:fs/promises";\nimport fs from "node:fs";\nfs.readdirSync(d);`), []);
  assert.deepEqual(fsWrites(`// fs.writeFileSync( in a comment, with no fs import`), []);
});
