/**
 * Server-only GitHub REST helpers for the /platform area.
 *
 * Auth: `GH_PLATFORM_TOKEN` (fine-grained PAT, actions:read + actions:write
 * on the org repos). Read endpoints degrade to unauthenticated calls (public
 * repos work, 60 req/h rate limit) when the token is unset; dispatch refuses.
 *
 * Never import this from client code — the token must not ship to browsers.
 */

const GH_API = "https://api.github.com";

function ghHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "sportsdataverse-web-platform",
  };
  const token = process.env.GH_PLATFORM_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/**
 * allSettled with bounded concurrency — 40+ tracked repos × 2 calls each
 * fired at once can trip GitHub's secondary (abuse) rate limit; ~10 in
 * flight stays comfortably under it.
 */
export async function settlePool<T, R>(
  items: T[],
  worker: (item: T) => Promise<R>,
  concurrency = 10
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const chunk = items.slice(i, i + concurrency);
    results.push(...(await Promise.allSettled(chunk.map(worker))));
  }
  return results;
}

export class GithubError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Hard cap on any single GitHub call so a slow upstream can't hang a page render. */
const GH_TIMEOUT_MS = 15_000;

/**
 * Response cache keyed by path. Three things make the /platform polling cheap:
 *
 * 1. **ETag / `If-None-Match`** — GitHub does NOT charge the rate limit for a
 *    `304 Not Modified`. The Automation pillar fans out over 40+ repos × 2 calls
 *    on every refresh; without conditional requests that is ~85+ calls a minute
 *    per open tab, which alone can exhaust the 5,000/h budget in ~17 minutes.
 * 2. **Freshness window** — inside `FRESH_MS` we skip the network entirely.
 * 3. **In-flight dedupe** — N concurrent callers collapse to one fetch.
 *
 * On an error (notably a 403 rate-limit) we serve the stale body rather than
 * failing the page.
 *
 * Note: on serverless this is per-instance memory, so it is a big win but not a
 * shared cache; the ETag path is what actually protects the rate limit.
 */
type GhCacheEntry = { etag?: string; data: unknown; ts: number };
const _ghCache = new Map<string, GhCacheEntry>();
const _ghInflight = new Map<string, Promise<unknown>>();
const FRESH_MS = 120_000;

async function ghGet<T>(path: string): Promise<T> {
  const now = Date.now();
  const hit = _ghCache.get(path);
  if (hit && now - hit.ts < FRESH_MS) return hit.data as T;

  const existing = _ghInflight.get(path);
  if (existing) return existing as Promise<T>;

  const inflight = (async () => {
    const headers = { ...(ghHeaders() as Record<string, string>) };
    if (hit?.etag) headers["If-None-Match"] = hit.etag;

    const res = await fetch(`${GH_API}${path}`, {
      headers,
      signal: AbortSignal.timeout(GH_TIMEOUT_MS),
    });

    // 304: unchanged, and free of rate-limit cost — refresh freshness, reuse body.
    if (res.status === 304 && hit) {
      hit.ts = now;
      return hit.data as T;
    }
    if (!res.ok) {
      if (hit) return hit.data as T; // serve stale (e.g. through a 403 rate-limit)
      throw new GithubError(res.status, `GitHub ${path} -> ${res.status}`);
    }

    const data = (await res.json()) as T;
    _ghCache.set(path, {
      etag: res.headers.get("etag") ?? undefined,
      data,
      ts: now,
    });
    return data;
  })().finally(() => _ghInflight.delete(path));

  _ghInflight.set(path, inflight);
  return inflight as Promise<T>;
}

// ---------------------------------------------------------------------------
// Workflows / runs (Automation pillar)
// ---------------------------------------------------------------------------

export type WorkflowRunSummary = {
  id: number;
  run_number: number;
  event: string;
  status: string | null; // queued | in_progress | completed
  conclusion: string | null; // success | failure | cancelled | ...
  html_url: string;
  created_at: string;
  updated_at: string;
};

export type WorkflowSummary = {
  id: number;
  name: string;
  path: string; // ".github/workflows/<file>"
  file: string; // "<file>"
  state: string; // active | disabled_*
  html_url: string;
  latest_run: WorkflowRunSummary | null;
};

type GhWorkflow = {
  id: number;
  name: string;
  path: string;
  state: string;
  html_url: string;
};

type GhRun = WorkflowRunSummary & { workflow_id: number };

/**
 * List a repo's workflows with each one's latest run. Two API calls per repo
 * (workflows + last 50 runs), matched in memory — cheap enough for a
 * dashboard, no pagination loops.
 */
export async function listRepoWorkflows(repo: string): Promise<WorkflowSummary[]> {
  const [wfs, runs] = await Promise.all([
    ghGet<{ workflows: GhWorkflow[] }>(`/repos/${repo}/actions/workflows?per_page=100`),
    ghGet<{ workflow_runs: GhRun[] }>(`/repos/${repo}/actions/runs?per_page=50`),
  ]);
  const latestByWorkflow = new Map<number, GhRun>();
  for (const run of runs.workflow_runs) {
    // Runs come newest-first; keep the first seen per workflow.
    if (!latestByWorkflow.has(run.workflow_id)) latestByWorkflow.set(run.workflow_id, run);
  }
  return wfs.workflows.map((wf) => {
    const run = latestByWorkflow.get(wf.id) ?? null;
    return {
      id: wf.id,
      name: wf.name,
      path: wf.path,
      file: wf.path.split("/").pop() ?? wf.path,
      state: wf.state,
      html_url: wf.html_url,
      latest_run: run
        ? {
            id: run.id,
            run_number: run.run_number,
            event: run.event,
            status: run.status,
            conclusion: run.conclusion,
            html_url: run.html_url,
            created_at: run.created_at,
            updated_at: run.updated_at,
          }
        : null,
    };
  });
}

/** Trigger workflow_dispatch on `ref` (default branch name). 204 on success. */
export async function dispatchWorkflow(
  repo: string,
  workflowFile: string,
  ref = "main"
): Promise<void> {
  if (!process.env.GH_PLATFORM_TOKEN) {
    throw new GithubError(503, "GH_PLATFORM_TOKEN is not configured; dispatch is disabled.");
  }
  const res = await fetch(
    `${GH_API}/repos/${repo}/actions/workflows/${encodeURIComponent(workflowFile)}/dispatches`,
    {
      method: "POST",
      headers: { ...ghHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ ref }),
      signal: AbortSignal.timeout(GH_TIMEOUT_MS),
    }
  );
  if (res.status !== 204) {
    const body = await res.text();
    throw new GithubError(res.status, `dispatch ${repo}/${workflowFile} -> ${res.status}: ${body.slice(0, 300)}`);
  }
}

// ---------------------------------------------------------------------------
// Releases (Datasets pillar)
// ---------------------------------------------------------------------------

export type ReleaseAssetSummary = {
  name: string;
  size: number;
  download_count: number;
  updated_at: string;
  browser_download_url: string;
};

export type ReleaseSummary = {
  tag: string;
  name: string | null;
  html_url: string;
  published_at: string | null;
  /** Newest asset upload time — the real "last refreshed" for long-lived data releases. */
  latest_asset_at: string | null;
  asset_count: number;
  total_size: number;
  assets: ReleaseAssetSummary[];
};

type GhRelease = {
  id: number;
  tag_name: string;
  name: string | null;
  html_url: string;
  published_at: string | null;
  assets: {
    name: string;
    size: number;
    download_count: number;
    updated_at: string;
    browser_download_url: string;
  }[];
};

/**
 * FULL asset list for one release tag (the release object's embedded assets
 * cap at ~100; the assets endpoint paginates). Feeds the explore asset picker.
 */
export async function listReleaseAssets(repo: string, tag: string): Promise<ReleaseAssetSummary[]> {
  const release = await ghGet<GhRelease>(
    `/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`
  );
  let raw = release.assets;
  if (raw.length >= 100) {
    raw = [];
    for (let page = 1; page <= 5; page++) {
      const batch = await ghGet<GhRelease["assets"]>(
        `/repos/${repo}/releases/${release.id}/assets?per_page=100&page=${page}`
      );
      raw.push(...batch);
      if (batch.length < 100) break;
    }
  }
  return raw
    .map((a) => ({
      name: a.name,
      size: a.size,
      download_count: a.download_count,
      updated_at: a.updated_at,
      browser_download_url: a.browser_download_url,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Every tag name in a repo, alphabetical, from one small unpaginated response. For callers that
 * need release names only: sportsdataverse-data's 498 releases are 51 MB of JSON over five pages
 * (13 s, 2026-12-22) through `listRepoReleases`, and 0.2 MB in 0.4 s here. Tags are made only by
 * publishing a release in that repo, so the two sets are equal (checked the same day).
 */
export async function listRepoTags(repo: string): Promise<string[]> {
  const refs = await ghGet<{ ref: string }[]>(`/repos/${repo}/git/matching-refs/tags`);
  return refs.map((r) => r.ref.replace(/^refs\/tags\//, ""));
}

/**
 * A repo's releases — ALL of them (paginated up to `maxPages`×100; the org's
 * biggest repo, sportsdataverse-data, had 350 on 2026-09-26 — a 3-page cap
 * silently dropped its 50 oldest, espn_cfb_pbp among them), sorted by newest-asset
 * activity rather than the API's created-at order: the org's data releases
 * are long-lived tags whose assets get re-uploaded, so creation order buries
 * the freshest data. Assets are truncated to the newest 20 per release;
 * `asset_count`/`total_size` always reflect the full set.
 */
export async function listRepoReleases(repo: string, maxPages = 10): Promise<ReleaseSummary[]> {
  const releases: GhRelease[] = [];
  // ponytail: 10-page cap; raise or paginate lazily when a repo nears 1,000 releases
  for (let page = 1; page <= maxPages; page++) {
    const batch = await ghGet<GhRelease[]>(`/repos/${repo}/releases?per_page=100&page=${page}`);
    releases.push(...batch);
    if (batch.length < 100) break;
    if (page === maxPages) {
      console.warn(`listRepoReleases: ${repo} filled all ${maxPages} pages; older releases were dropped`);
    }
  }
  const newestAssetAt = (rel: GhRelease): string =>
    rel.assets.reduce(
      (max, a) => (a.updated_at > max ? a.updated_at : max),
      rel.published_at ?? ""
    );
  releases.sort((a, b) => (newestAssetAt(a) < newestAssetAt(b) ? 1 : -1));
  return releases.map((rel) => ({
    tag: rel.tag_name,
    name: rel.name,
    html_url: rel.html_url,
    published_at: rel.published_at,
    latest_asset_at: newestAssetAt(rel) || null,
    asset_count: rel.assets.length,
    total_size: rel.assets.reduce((sum, a) => sum + a.size, 0),
    assets: rel.assets
      .slice()
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
      .slice(0, 20)
      .map((a) => ({
        name: a.name,
        size: a.size,
        download_count: a.download_count,
        updated_at: a.updated_at,
        browser_download_url: a.browser_download_url,
      })),
  }));
}
