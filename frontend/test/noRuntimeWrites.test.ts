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
const WRITE = /\b(writeFileSync|writeFile|appendFileSync|appendFile|mkdirSync|mkdir|createWriteStream|copyFileSync|copyFile|renameSync|rmSync|unlinkSync)\s*\(/;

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
  const writers = scanned.filter((f) => WRITE.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(frontendRoot, f));
  assert.deepEqual(writers, []);
});

test('the scan catches the #148 write', () => {
  assert.ok(WRITE.test("writeFileSync('./public/feed.xml', rss)"));
  assert.ok(!WRITE.test("readFileSync('./public/feed.xml', 'utf8')"));
});
