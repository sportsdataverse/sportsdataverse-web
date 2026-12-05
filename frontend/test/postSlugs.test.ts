import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isPublishedSlug, publishedSlugs } from '../lib/postSlugs.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, '..');

test('every published post and snippet in the repo is a valid views slug', () => {
  const slugs = publishedSlugs(frontend);
  assert.ok(slugs.has('intro-to-hoopR'), 'a blog post');
  assert.ok(slugs.has('baseballr-statcast-exit-velocity'), 'a snippet');
  const mdx = ['posts', 'snippets'].flatMap((d) =>
    fs.readdirSync(path.join(frontend, d)).filter((f) => f.endsWith('.mdx')));
  assert.equal(slugs.size, mdx.length, 'all repo content is published today');
});

test('junk, traversal and near-miss slugs are rejected', () => {
  for (const bad of ['some-post', '', '../package', 'posts/intro-to-hoopR', 'intro-to-hoopR.mdx', 'INTRO-TO-HOOPR', 'md']) {
    assert.equal(isPublishedSlug(bad, frontend), false, bad);
  }
});

test('an unpublished file is not a valid slug', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'slugs-'));
  for (const d of ['posts', 'snippets']) fs.mkdirSync(path.join(root, d));
  fs.writeFileSync(path.join(root, 'posts', 'live.mdx'), '---\npublished: true\n---\nbody');
  fs.writeFileSync(path.join(root, 'posts', 'draft.mdx'), '---\npublished: false\n---\nbody');
  fs.writeFileSync(path.join(root, 'snippets', 'notes.md'), '---\npublished: true\n---\nbody');
  assert.deepEqual([...publishedSlugs(root)], ['live']);
});

// The route imports next/server, which `node --test` can't load, so this checks its
// source: both handlers reject an unknown slug before any Supabase call.
test('the views route checks the slug before reading or writing Supabase', () => {
  const src = fs.readFileSync(path.join(frontend, 'app/api/views/[slug]/route.ts'), 'utf8');
  for (const [handler, call] of [['GET', 'getViewBySlug(slug)'], ['POST', 'addView(slug)']]) {
    const body = src.slice(src.indexOf(`export async function ${handler}(`));
    const guard = body.indexOf('if (!isPublishedSlug(slug)) return notAPost();');
    assert.notEqual(guard, -1, `${handler} must check the slug`);
    assert.ok(guard < body.indexOf(call), `${handler} must check before ${call}`);
  }
});
