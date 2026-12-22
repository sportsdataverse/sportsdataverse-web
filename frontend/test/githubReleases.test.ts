import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listRepoReleases, listRepoTags } from '../lib/platform/github.ts';

// sportsdataverse-data had 350 releases on 2026-09-26. A three-page cap
// silently dropped the 50 OLDEST — espn_cfb_pbp, espn_nba_pbp, nba_stats_pbp,
// the ESPN shots and rosters releases — from Explore and Datasets.
test('every page of releases is read, not just the first three', async () => {
  const real = globalThis.fetch;
  const sizes = [100, 100, 100, 50];
  globalThis.fetch = (async (url: string | URL | Request) => {
    const page = Number(new URL(String(url)).searchParams.get('page'));
    const n = sizes[page - 1] ?? 0;
    const body = Array.from({ length: n }, (_, i) => ({
      tag_name: `t${page}_${i}`, name: null, html_url: '', published_at: '2026-01-01T00:00:00Z', assets: [],
    }));
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    const releases = await listRepoReleases('sportsdataverse/test-many-releases');
    assert.equal(releases.length, 350);
    assert.ok(releases.some((r) => r.tag === 't4_49'));
  } finally {
    globalThis.fetch = real;
  }
});

test('hitting the page cap on a full page warns once, naming repo and cap', async (t) => {
  const real = globalThis.fetch;
  globalThis.fetch = (async () => {
    const body = Array.from({ length: 100 }, (_, i) => ({
      tag_name: `t${i}`, name: null, html_url: '', published_at: '2026-01-01T00:00:00Z', assets: [],
    }));
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const warn = t.mock.method(console, 'warn', () => {});
  try {
    await listRepoReleases('sportsdataverse/test-capped-releases', 2);
    assert.equal(warn.mock.callCount(), 1);
    const msg = String(warn.mock.calls[0].arguments[0]);
    assert.match(msg, /sportsdataverse\/test-capped-releases/);
    assert.match(msg, /\b2 pages\b/);
  } finally {
    globalThis.fetch = real;
  }
});

// Every public page's ticker reads the release tags. The full release list is 51 MB for
// sportsdataverse-data, about 13 s, so it never finished inside a 15 s function to be cached.
test('the tag names come from one small request, not the paged release list', async () => {
  const real = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (url: string | URL | Request) => {
    urls.push(String(url));
    // the shape GitHub returned on 2026-12-22, trimmed to three of 498
    const body = ['ID', 'espn_cfb_pbp', 'v1/nested'].map((t) => ({
      ref: `refs/tags/${t}`, node_id: 'x', url: '', object: { sha: '0', type: 'commit', url: '' },
    }));
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    assert.deepEqual(await listRepoTags('sportsdataverse/test-tags'), ['ID', 'espn_cfb_pbp', 'v1/nested']);
    assert.deepEqual(urls, ['https://api.github.com/repos/sportsdataverse/test-tags/git/matching-refs/tags']);
  } finally {
    globalThis.fetch = real;
  }
  const facts = readFileSync('lib/siteFacts.ts', 'utf8');
  assert.match(facts, /listRepoTags\(RELEASES_REPO\)/);
  assert.doesNotMatch(facts, /listRepoReleases/);
});
