import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { frame, type LiveFrame } from "./liveTimeline.ts";
import { leagueNames } from "./workspaceQuery.ts";
import { replayIds, replayGames, type ReplayId } from "./replayGames.ts";

const game = z.strictObject({ mode: z.literal("feed"), league: z.enum(leagueNames), game: z.string().regex(/^\d{1,12}$/) });
export const selection = z.union([game, z.strictObject({ mode: z.literal("demo"), replay: z.enum(replayIds).optional() })]);
type Game = z.infer<typeof game>;
type Connection = { owner: string; cursor: string; signal: AbortSignal };
export type StreamItem = LiveFrame | "complete";

// Enable only after verifying the upstream event schema, owner authorization,
// league coverage and resume semantics. No URL or credentials from the browser.
export type VerifiedFeed = {
  leagues: readonly Game["league"][];
  path: (selection: Game) => string;
  authorize: (owner: string, signal: AbortSignal) => Promise<Headers>;
  decode: (body: ReadableStream<Uint8Array>, signal: AbortSignal) => AsyncIterable<StreamItem>;
};
export function configuredFeed(): VerifiedFeed | undefined {
  return undefined;
}

export async function* upstream(
  feed: VerifiedFeed, game: Game, {owner, cursor, signal}: Connection,
  fetchImpl = fetch, base = process.env.SDV_DATA_API_URL ?? "https://data.sportsdataverse.org",
): AsyncGenerator<StreamItem> {
  const origin = new URL(base);
  const url = new URL(feed.path(game), origin);
  if (!feed.leagues.includes(game.league) || url.origin !== origin.origin ||
      url.protocol !== "https:" || url.username || url.password) throw new Error("Unverified feed");
  const headers = await feed.authorize(owner, signal);
  headers.set("Accept", "text/event-stream");
  if (cursor) headers.set("Last-Event-ID", cursor);
  const response = await fetchImpl(url, { headers, cache: "no-store", redirect: "error", signal });
  if (!response.body) throw new Error("Empty stream");
  try {
    if (response.status !== 200 || response.headers.get("content-type")?.split(";")[0].trim() !== "text/event-stream") {
      throw new Error("Feed unavailable");
    }
    for await (const item of feed.decode(response.body, signal)) {
      yield item === "complete" ? item : frame.parse(item);
    }
  } finally {
    await response.body.cancel().catch(() => {});
  }
}

// Fictional fixture. Drop the stream after two plays. On reconnect, repeat
// the last play, deliver a late correction and then finish the sequence.
const demo: LiveFrame[] = [
  {cursor:"1", plays:[{id:"a", order:1, revision:0, clock:"Q1 11:42", text:"North · jumper initially scored as two points"}]},
  {cursor:"2", plays:[{id:"b", order:2, revision:0, clock:"Q1 11:25", text:"South · layup"}]},
  {cursor:"3", plays:[{id:"c", order:3, revision:0, clock:"Q1 11:07", text:"North · turnover"}]},
  {cursor:"4", plays:[{id:"a", order:1, revision:1, clock:"Q1 11:42", text:"North · jumper corrected to three points"}]},
  {cursor:"5", plays:[{id:"d", order:4, revision:0, clock:"Q1 10:58", text:"South · missed free throw"}]},
];

export async function* rehearsal({ cursor, signal }: Connection, interval = 1200, id: ReplayId = "north"): AsyncGenerator<StreamItem> {
  const [home, away, quarter] = replayGames[id];
  const start = cursor ? demo.findIndex(f => f.cursor === cursor) : 0;
  if (start < 0) throw new Error("Unknown cursor");
  for (let i = start; i < demo.length; i++) {
    const delay = id === "hill" && i === 1 && start === 0 ? interval * 8 : interval;
    await wait(delay, undefined, { signal });
    yield {
      cursor: demo[i].cursor,
      plays: demo[i].plays.map(play => ({
        ...play, clock: play.clock.replace("Q1", quarter),
        text: play.text.replace("North", home).replace("South", away),
      })),
    };
    if (i === 1 && start < 1) return;
  }
  yield "complete";
}
