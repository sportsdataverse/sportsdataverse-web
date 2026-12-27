import { liveCap } from "./liveAccess.ts";
import { LIVE_SEGMENT_MS, type LiveSlot } from "./liveSlots.ts";
import { selection, upstream, rehearsal, type VerifiedFeed } from "./liveSource.ts";
import { resumeId } from "./liveTimeline.ts";
import type { WorkspaceDeps } from "./workspace.ts";

type Deps = WorkspaceDeps & {
  reserve: (owner: string, cap: number) => Promise<LiveSlot | null>;
  feed?: VerifiedFeed;
  fixtureDelay?: number;
};

const headers = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "private, no-store, no-transform",
  "X-Accel-Buffering": "no",
};
const event = (data: unknown, id = "") =>
  (id ? "id: " + id + "\n" : "") + "data: " + JSON.stringify(data) + "\n\n";

export async function liveGet(req: Request, deps: Deps) {
  const refused = (status: number) => new Response(null, { status, headers });
  if (!deps.enabled) return refused(404);
  if (req.headers.get("sec-fetch-site") !== "same-origin" || !req.headers.get("accept")?.includes("text/event-stream")) return refused(403);
  const owner = await deps.owner();
  if (!owner) return refused(401);
  const parsed = selection.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  const cursor = req.headers.get("last-event-id") ?? "";
  if (!parsed.success || (cursor && !resumeId.safeParse(cursor).success)) return refused(400);
  const selected = parsed.data;
  const feed = deps.feed;
  if (selected.mode === "feed" && !feed?.leagues.includes(selected.league)) return refused(404);

  try {
    const usage = await deps.send({ method: "GET", path: "/v1/me/usage", owner, signal: req.signal });
    if (!usage.ok) return refused(usage.status);
    const cap = liveCap(await usage.json(), owner);
    if (!cap) return refused(403);
    const slot = await deps.reserve(owner, cap);
    if (!slot) return new Response(event({ type: "limit", cap }), { headers });

    const { release } = slot;
    const abort = new AbortController();
    const signal = abort.signal;
    let released: Promise<void> | undefined;
    function stop() {
      clearTimeout(timer);
      req.signal.removeEventListener("abort", stop);
      abort.abort();
      released ??= release().catch(() => {}); // abandoned leases expire automatically
      return released;
    }
    const timer = setTimeout(stop, LIVE_SEGMENT_MS);
    req.signal.addEventListener("abort", stop, { once: true });
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const encoder = new TextEncoder();
        const push = (text: string) => controller.enqueue(encoder.encode(text));
        try {
          if (req.signal.aborted) return;
          push("retry: 1500\n" + event({ type: "connected", count: slot.count, cap }));
          const context = { owner, cursor, signal };
          const frames = selected.mode === "demo" ? rehearsal(context, deps.fixtureDelay, selected.replay) : upstream(feed!, selected, context);
          for await (const item of frames) {
            // A slow client can resume from its last received cursor. Never
            // let an upstream producer fill an unbounded server-side queue.
            if (signal.aborted || (controller.desiredSize ?? 0) <= -8) break;
            if (item === "complete") {
              push(event({ type: "complete" }));
              break;
            }
            push(event({ type: "update", frame: item }, item.cursor));
          }
        } catch {
          if (!signal.aborted) push(event({ type: "unavailable" }));
        } finally {
          await stop();
          try { controller.close(); } catch { /* already cancelled */ }
        }
      },
      cancel: stop,
    });
    return new Response(stream, { headers });
  } catch {
    return refused(503);
  }
}
