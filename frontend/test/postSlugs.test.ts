import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import MDXContent from '../lib/MDXContent.ts';
import { readMdx } from '../lib/mdxFiles.ts';
import { isPublishedSlug, publishedSlugs } from '../lib/postSlugs.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, '..');

test('every published post and snippet in the repo is a valid views slug', () => {
  const slugs = publishedSlugs();
  assert.ok(slugs.has('intro-to-hoopR'), 'a blog post');
  assert.ok(slugs.has('baseballr-statcast-exit-velocity'), 'a snippet');
  for (const d of ['posts', 'snippets']) {
    for (const f of fs.readdirSync(path.join(frontend, d))) {
      if (!f.endsWith('.mdx')) continue;
      const published = Boolean(matter(fs.readFileSync(path.join(frontend, d, f))).data.published);
      assert.equal(slugs.has(f.slice(0, -'.mdx'.length)), published, `${d}/${f}`);
    }
  }
});

test('junk, traversal and near-miss slugs are rejected', () => {
  for (const bad of ['some-post', '', '../package', 'posts/intro-to-hoopR', 'intro-to-hoopR.mdx', 'INTRO-TO-HOOPR', 'md']) {
    assert.equal(isPublishedSlug(bad), false, bad);
  }
});

test('shared MDX reader rejects paths and keeps policy pages outside the counter', () => {
  for (const slug of ['../snippets/post', 'posts\\post', '']) {
    assert.throws(() => readMdx('posts', slug), /without a directory/);
  }
  assert.ok(readMdx('static_pages', 'terms-of-use').data.published);
  assert.equal(isPublishedSlug('terms-of-use'), false);
});

// Production answered 500 for /snippets/[slug] (the literal route pattern, which crawlers request):
// `dynamicParams = false` lets that one through, and the page read a file that never existed.
test('a slug with no file reads as null, so the page answers 404', () => {
  for (const folder of ['snippets', 'posts'] as const) {
    const content = new MDXContent(folder);
    for (const slug of ['[slug]', '%5Bslug%5D', 'no-such-post', '../package', '']) {
      assert.equal(content.getFrontMatter(slug), null, `${folder}/${slug}`);
      assert.equal(content.getRawSource(slug), null, `${folder}/${slug}`);
    }
    const [first] = content.getAllPosts();
    assert.equal(content.getRawSource(first.slug)?.meta.title, first.title);
  }
});

test('an unpublished file is not a valid slug', () => {
  const previous = process.cwd();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'slugs-'));
  try {
    for (const d of ['posts', 'snippets']) fs.mkdirSync(path.join(root, d));
    fs.writeFileSync(path.join(root, 'posts', 'live.mdx'), '---\npublished: true\n---\nbody');
    fs.writeFileSync(path.join(root, 'posts', 'draft.mdx'), '---\npublished: false\n---\nbody');
    fs.writeFileSync(path.join(root, 'snippets', 'notes.md'), '---\npublished: true\n---\nbody');
    process.chdir(root);
    assert.deepEqual([...publishedSlugs()], ['live']);
  } finally {
    process.chdir(previous);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// The route imports next/server, which `node --test` can't load, so this checks its
// source (comments stripped): each handler answers an unknown slug with a 404 before
// it loads Supabase, rate-limits, or reads or writes a row.
test('the views route checks the slug before Supabase or the rate limiter', () => {
  const src = fs
    .readFileSync(path.join(frontend, 'app/api/views/[slug]/route.ts'), 'utf8')
    .replace(/^\s*\/\/.*$/gm, '');
  assert.match(src, /const notAPost = \(\) =>[^\n]*\{ status: 404 \}/);
  const handlers: [string, string[]][] = [
    ['GET', ['import("@lib/supabase")', 'getViewBySlug(slug)']],
    ['POST', ['import("@lib/supabase")', 'rateLimited(', 'addView(slug)']],
  ];
  for (const [handler, calls] of handlers) {
    const start = src.indexOf(`export async function ${handler}(`);
    assert.notEqual(start, -1, handler);
    const next = src.indexOf('export async function', start + 1);
    const body = src.slice(start, next === -1 ? undefined : next);
    const guard = body.indexOf('if (!isPublishedSlug(slug)) return notAPost();');
    assert.notEqual(guard, -1, `${handler} must check the slug`);
    for (const call of calls) {
      const at = body.indexOf(call);
      assert.notEqual(at, -1, `${handler} calls ${call}`);
      assert.ok(guard < at, `${handler} must check the slug before ${call}`);
    }
  }
});
