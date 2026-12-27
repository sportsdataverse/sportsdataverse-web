import { SHOTS_LEAGUES } from "../content/shots.ts";
import { appearances, boxSchema, formInput } from "./playerForm.ts";
import { canRank } from "./statTables.ts";
import type { WorkspaceDeps } from "./workspace.ts";

export async function formPost(req: Request, deps: WorkspaceDeps) {
  function reply(data: unknown, status = 200) {
    return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  }
  if (!deps.enabled) return reply({}, 404);
  const owner = await deps.owner();
  if (!owner) return reply({ message: "Sign in to view player form." }, 401);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return reply({ message: "JSON required." }, 415);
  const parsed = formInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ message: "Choose a supported league, season and ESPN athlete ID." }, 400);
  const selection = parsed.data;
  const { league, season, player } = selection;
  const shots = SHOTS_LEAGUES[league];
  const read = (table: string, playerCol: string, fields: string[], limit: number) => {
    const query = new URLSearchParams({ season: String(season), [playerCol]: player, select: fields.join(","), limit: String(limit) });
    return deps.send({ owner, method: "GET", path: `/v1/me/workspace/query/${league}/${table}?${query}`, signal: req.signal });
  };
  try {
    const usage = await deps.send({ method: "GET", owner, path: "/v1/me/usage" });
    if (!usage.ok) return reply({message: "Cannot verify account access."}, usage.status);
    const account = await usage.json();
    if (account.owner !== owner || account.metered !== true || !canRank(account.tier)) {
      return reply({ message: "Player form starts on Hobby." }, 403);
    }
    const boxLimit = 250, shotLimit = 5000;
    const box = await read("player_box", "athlete_id", Object.keys(boxSchema.shape), boxLimit);
    if (!box.ok) return reply({ message: "Could not read box scores. Check access and usage." }, box.status);
    const { data: boxes, next, next_cursor } = await box.json();
    if (next || next_cursor || !Array.isArray(boxes) || boxes.length >= boxLimit) return reply({ message: "Incomplete game log." }, 422);
    if (!appearances(selection, boxes, []).length) return reply({ games: [] });
    const result = await read(shots.table, shots.playerCol, ["game_id", "season", shots.playerCol, ...shots.select], shotLimit);
    if (!result.ok) return reply({ message: "Could not read shots. Check access and usage." }, result.status);
    const { data: rows, next: moreShots, next_cursor: shotCursor } = await result.json();
    if (moreShots || shotCursor || !Array.isArray(rows) || rows.length >= shotLimit) return reply({ message: "Incomplete shot log." }, 422);
    return reply({ games: appearances(selection, boxes, rows) });
  } catch {
    return reply({message: "Could not verify the player and game data. Try again later."}, 503);
  }
}
