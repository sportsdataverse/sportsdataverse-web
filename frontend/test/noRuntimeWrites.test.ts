import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

// Vercel's filesystem is read-only at request time. The home page of #148 wrote
// public/feed.xml and the sitemap while rendering; every render of that deployment
// still throws EROFS (Sentry SPORTSDATAVERSE-WEB-2, 4,000+ events). #153 moved both
// files to static route handlers. This scan keeps file writes out of every source
// file under frontend/ except the top-level build-time scripts/ and the tests.
const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Skipped anywhere: installed and built output. Skipped only at frontend/'s top level:
// build-time scripts, the tests, static assets and local output. A shipped folder
// that happens to be called test/ or scripts/ deeper down is still scanned.
const SKIP_ANYWHERE = new Set(['node_modules', '.next']);
const SKIP_TOP = new Set(['scripts', 'test', 'public', 'img', 'out', 'coverage']);

// node:fs / fs/promises calls that change the filesystem (the Sync twins too). `open`
// is here because the handle it returns can write; shipped code reads with readFile.
const WRITERS = new Set(['open', 'writeFile', 'appendFile', 'mkdir', 'mkdtemp', 'createWriteStream', 'copyFile', 'cp', 'rename', 'rm', 'rmdir', 'unlink', 'truncate', 'ftruncate', 'symlink', 'link', 'writev', 'write', 'utimes', 'chmod', 'chown']);
const isWriter = (name: string) => WRITERS.has(name.replace(/Sync$/, ''));
const FS_IMPORT = /import\s+(type\s+)?([\w*\s{},]+?)\s+from\s+["'](?:node:)?fs(?:\/promises)?["']/g;

/** The fs writers a source file imports or calls through an fs binding. */
export function fsWrites(src: string): string[] {
  const found: string[] = [];
  // require("fs") / import("node:fs"): flag it, the binding is too loose to follow
  for (const [m] of src.matchAll(/\b(?:require|import)\s*\(\s*["'](?:node:)?fs(?:\/promises)?["']\s*\)/g)) found.push(m);
  const bindings: string[] = [];
  for (const [, typeOnly, clause] of src.matchAll(FS_IMPORT)) {
    if (typeOnly) continue; // `import type { … }` is erased at build
    const named = clause.match(/\{([^}]*)\}/)?.[1] ?? '';
    for (const spec of named.split(',')) {
      if (/^\s*type\s/.test(spec)) continue; // `{ type WriteStream }`, erased too
      const [name, alias] = spec.trim().split(/\s+as\s+/);
      if (name === 'promises') bindings.push(alias ?? name); // `import { promises as fsp } from "fs"`
      else if (name && isWriter(name)) found.push(name);
    }
    // default or namespace binding: `import fs from`, `import * as fsp from`, `import fs, { x } from`
    const binding = clause.replace(/\{[^}]*\}/, '').replace(/\*\s*as\s+/, '').replace(/,/g, ' ').trim();
    if (binding) bindings.push(binding);
  }
  // bindings grows as we go: `const fsp = fs.promises` and `const { promises: fsp } = fs`
  // add fsp, which is then scanned like the import it came from.
  for (const b of bindings) {
    for (const [, alias] of src.matchAll(new RegExp(`\\b(?:const|let|var)\\s+(\\w+)\\s*=\\s*${b}\\.promises\\b`, 'g'))) {
      if (!bindings.includes(alias)) bindings.push(alias);
    }
    for (const [, name] of src.matchAll(new RegExp(`\\b${b}\\.(?:promises\\.)?(\\w+)\\s*\\(`, 'g'))) {
      if (isWriter(name)) found.push(name);
    }
    // `const { writeFileSync } = fs`
    for (const [, names] of src.matchAll(new RegExp(`\\{([^}]*)\\}\\s*=\\s*${b}\\b`, 'g'))) {
      for (const n of names.split(',')) {
        const [name, alias] = n.trim().split(/\s*:\s*/);
        if (name === 'promises') {
          const b2 = alias ?? name; // `{ promises }` or `{ promises: fsp }`
          if (!bindings.includes(b2)) bindings.push(b2);
        } else if (name && isWriter(name)) found.push(name);
      }
    }
  }
  return found;
}

function sources(dir = frontendRoot, root = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) {
      const skip = SKIP_ANYWHERE.has(e.name) || (dir === root && SKIP_TOP.has(e.name));
      return skip ? [] : sources(abs, root);
    }
    return /\.(ts|tsx|js|mjs|cjs)$/.test(e.name) ? [abs] : [];
  });
}

test('no shipped code writes to the filesystem (read-only on Vercel)', () => {
  const scanned = sources();
  assert.ok(scanned.some((f) => f.endsWith('sentry.server.config.ts')) && scanned.length > 100, `scanned only ${scanned.length} files`);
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
  assert.deepEqual(fsWrites(`import { promises as fsp } from "node:fs";\nawait fsp.writeFile(p, x);`), ['writeFile']);
  assert.deepEqual(fsWrites(`import { promises } from "fs";\nawait promises.rm(p);`), ['rm']);
  assert.deepEqual(fsWrites(`import fs from "node:fs";\nconst { writeFileSync: w, readFileSync } = fs;`), ['writeFileSync']);
  assert.equal(fsWrites(`const fs = require("fs");`).length, 1);
  assert.equal(fsWrites(`const fs = await import("node:fs");`).length, 1);
  // a write handle, and fs.promises reached through an alias
  assert.deepEqual(fsWrites(`import { openSync } from "node:fs";\nconst fd = openSync(p, "w");`), ['openSync']);
  assert.deepEqual(fsWrites(`import fs from "node:fs";\nconst fh = await fs.promises.open(p, "w");`), ['open']);
  assert.deepEqual(fsWrites(`import fs from "node:fs";\nconst fsp = fs.promises;\nawait fsp.writeFile(p, x);`), ['writeFile']);
  assert.deepEqual(fsWrites(`import fs from "node:fs";\nconst { promises: fsp } = fs;\nawait fsp.unlink(p);`), ['unlink']);
  assert.deepEqual(fsWrites(`import fs from "node:fs";\nconst { promises } = fs;\nawait promises.writeFile(p, x);`), ['writeFile']);
  // type-only imports are erased at build and write nothing
  assert.deepEqual(fsWrites(`import type { WriteStream, writeFileSync } from "node:fs";`), []);
  assert.deepEqual(fsWrites(`import { readFileSync, type WriteStream } from "node:fs";`), []);
});

test('the walk skips build output anywhere and test/ and scripts/ only at the top', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nrw-'));
  try {
    for (const rel of ['a.ts', 'test/t.ts', 'scripts/s.mjs', 'public/p.js', 'node_modules/x/i.js', 'lib/.next/n.js',
      'lib/test/kept.ts', 'app/scripts/kept.tsx', 'lib/node_modules/y/j.js', 'README.md']) {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), '');
    }
    const found = sources(root).map((f) => path.relative(root, f).split(path.sep).join('/')).sort();
    assert.deepEqual(found, ['a.ts', 'app/scripts/kept.tsx', 'lib/test/kept.ts']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
