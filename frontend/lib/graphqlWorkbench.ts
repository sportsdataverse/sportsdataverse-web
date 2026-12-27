import { z } from "zod";
import type { WorkspaceDeps } from "./workspace.ts";
import { historical, operation, validGraphKey, type Operation } from "./graphqlExamples.ts";
import { liveCap } from "./liveAccess.ts";
import { LIVE_SEGMENT_MS, type LiveSlot } from "./liveSlots.ts";
import { scrubString } from "./sentryScrub.ts";

const usage = z.object({
  owner: z.string().min(1), tier: z.enum(["scale", "team", "commercial"]),
  metered: z.literal(true), features: z.array(z.string()),
});

export function graphAccess(raw: unknown, owner: string) {
  const parsed = usage.safeParse(raw);
  if (!parsed.success || parsed.data.owner !== owner || !parsed.data.features.includes("graphql")) return null;
  return { tier: parsed.data.tier, cap: liveCap(raw, owner) };
}

// Separate rollout controls until the subscription service is verified.
export const graphFlags = () => ({
  queries: process.env.SDV_GRAPHQL_WORKBENCH === "1",
  live: process.env.SDV_GRAPHQL_WORKBENCH_LIVE === "1",
});

type Dependencies = WorkspaceDeps & {
  flags: ReturnType<typeof graphFlags>;
  fetch: typeof fetch;
  reserve: (owner: string, cap: number) => Promise<LiveSlot | null>;
};
const headers = { "Cache-Control": "private, no-store" };
const problem = (message: string, status: number) => Response.json({ message }, { status, headers });
const rejected = "GraphQL request refused.";
const root = "https://data.sportsdataverse.org/v1/";
const envelope = z.object({
  errors: z.array(z.object({ message: z.string() })).optional(),
  detail: z.union([z.string(), z.object({ message: z.string() })]).optional(),
  data: z.record(z.string(), z.unknown()).nullable().optional(),
});
const scalar = z.union([z.string().max(250), z.number(), z.boolean(), z.null()]);

function result(raw: unknown, op: Operation, key: string, ok = true) {
  const payload = envelope.safeParse(raw);
  if (!payload.success) return { message: rejected };
  const { errors, detail, data } = payload.data;
  const error = errors?.[0]?.message ?? (typeof detail === "string" ? detail : detail?.message);
  if (detail || !ok || !data || errors || JSON.stringify(data).includes(key)) {
    // Some server budget checks answer 200 with errors and partial data.
    return { message: error && /cost|budget|row limit|quota/i.test(error)
      ? scrubString(error.replaceAll(key, "[Filtered]")).slice(0, 300) : rejected };
  }
  if (!op.fields) {
    const live = z.object({ __typename: z.string().regex(/^[A-Za-z_]{1,64}$/) }).safeParse(data.liveGame);
    return live.success ? { type: live.data.__typename } : { message: "No live game returned." };
  }
  const page = z.object({
    nodes: z.array(z.record(z.string(), scalar)).max(op.variables.first),
    totalCount: z.number().int().nonnegative().optional(),
  }).safeParse(data[op.kind]);
  if (!page.success || (op.variables.count && page.data.totalCount === undefined) ||
      !page.data.nodes.every(row => op.fields.every(f => Object.hasOwn(row, f)))) return { message: rejected };
  return {
    rows: page.data.nodes.map(row => Object.fromEntries(op.fields.map(f => [f, row[f]]))),
    total: page.data.totalCount,
  };
}

// Consume one bounded graphql-sse operation. Relay only sanitized envelopes,
// never upstream headers, extensions, arbitrary event data or credentials.
function subscribe(source: ReadableStream<Uint8Array>, op: Operation, key: string,
  signal: AbortSignal, finish: () => Promise<void>) {
  const reader = source.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const output = new ReadableStream<Uint8Array>({
    async start(controller) {
      let pending = "";
      const stop = () => { void reader.cancel().catch(() => {}); };
      signal.addEventListener("abort", stop, { once: true });
      if (signal.aborted) stop();
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) {
            if (signal.aborted) return;
            throw new Error();
          }
          pending += decoder.decode(chunk.value, { stream: true });
          if (pending.length > 65536) throw new Error();
          const blocks = pending.split(/\r?\n\r?\n/);
          pending = blocks.pop()!;
          for (const block of blocks) {
            const lines = block.split(/\r?\n/);
            const event = lines.find(line => line.startsWith("event:"))?.slice(6).trim();
            if (event === "complete") return;
            if (!event && lines.every(l => !l || l.startsWith(":"))) continue;
            if (event !== "next") throw new Error();
            const json = lines.filter(l => l.startsWith("data:")).map(l => l.slice(5)).join("\n");
            const value = result(JSON.parse(json), op, key);
            controller.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
            if (value.message) return;
          }
        }
      } catch {
        if (!signal.aborted) controller.enqueue(encoder.encode('{"message":"Subscription interrupted."}\\n'));
      } finally {
        signal.removeEventListener("abort", stop);
        stop();
        await finish();
        try { controller.close(); } catch { /* reader cancelled */ }
      }
    },
    cancel: finish,
  });
  return new Response(output, { headers: { ...headers, "Content-Type": "application/x-ndjson" } });
}

export async function graphqlPost(req: Request, deps: Dependencies) {
  if (!deps.enabled || !deps.flags.queries) return problem("GraphQL execution is off.", 404);
  if (req.headers.get("sec-fetch-site") !== "same-origin" ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json") return problem(rejected, 403);
  const owner = await deps.owner();
  if (!owner) return problem("Sign in again.", 401);
  const op = operation(await req.json().catch(() => null));
  if (!op) return problem("Use one supported example and check the variables.", 400);
  const live = !historical(op.kind);
  if (live && !deps.flags.live) return problem("Live execution is off.", 404);
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ") || !validGraphKey(auth.slice(7))) return problem("Enter your API key.", 401);
  const key = auth.slice(7);
  const streaming = op.kind === "subscription";
  const abort = new AbortController();
  const signal = AbortSignal.any([req.signal, abort.signal, AbortSignal.timeout(streaming ? LIVE_SEGMENT_MS : 30000)]);
  let slot: LiveSlot | null = null;
  async function finish() {
    const lease = slot;
    slot = null;
    abort.abort();
    await lease?.release().catch(() => {}); // The lease also expires if the store is unreachable.
  }
  let handedOff = false;
  try {
    const account = await deps.send({ method: "GET", path: "/v1/me/usage", owner, signal });
    const access = account.ok && graphAccess(await account.json(), owner);
    if (!access || (live && !access.cap)) return problem("This plan cannot run that operation.", 403);

    // Only the customer's key goes to GraphQL. Neither the site's proxy key
    // nor a browser-provided identity may authorize the metered request.
    const options = { signal, redirect: "error", credentials: "omit", cache: "no-store" } as const;
    const check = await deps.fetch(root + "me/usage", { ...options, headers: { Authorization: auth } });
    const customer = check.ok && graphAccess(await check.json(), owner);
    if (!customer || customer.tier !== access.tier || (live && !customer.cap)) {
      return problem("Use an eligible key for this account.", 403);
    }
    if (streaming) {
      slot = await deps.reserve(owner, Math.min(access.cap, customer.cap));
      if (!slot) return problem("Stream limit reached. Stop another connection first.", 429);
    }
    signal.throwIfAborted();
    const response = await deps.fetch(root + "graphql", {
      ...options, method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/json", Accept: streaming ? "text/event-stream" : "application/json" },
      body: JSON.stringify({ query: op.document, variables: op.variables }),
    });
    if (response.headers.get("content-type")?.split(";")[0] === "text/event-stream") {
      if (!response.ok || !streaming || !response.body) return problem(rejected, response.status === 429 ? 429 : 502);
      const stream = subscribe(response.body, op, key, signal, finish);
      handedOff = true;
      return stream;
    }
    const value = result(await response.json().catch(() => null), op, key, response.ok && !streaming);
    return value.message ? problem(value.message, response.status === 429 ? 429 : response.status >= 500 ? 502 : 422)
      : Response.json(value, { headers });
  } catch {
    return problem("The data service is unavailable.", 503);
  } finally {
    if (!handedOff) await finish();
  }
}
