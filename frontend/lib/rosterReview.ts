import { run, type Report } from "./history/read.ts";
import type { WorkspaceDeps } from "./workspace.ts";
import { reviewRequest } from "./seasonReview.ts";
import { reportError, reportReply } from "./workspaceReport.ts";
import type { Row } from "./workspaceQuery.ts";

function membership(rows: Row[]) {
  const ids = new Set<string>();
  for (const r of rows) {
    if (
      !/^\d{1,14}$/.test(String(r.athlete_id)) ||
      !/^\d{1,14}$/.test(String(r.team_id)) ||
      typeof r.team_display_name !== "string"
    )
      throw reportError(
        "A roster identity or team name could not be resolved.",
        422,
      );
    const key = r.athlete_id + "/" + String(r.team_id);
    if (ids.has(key))
      throw reportError(
        "Ambiguous roster entries. Check the source before copying.",
        422,
      );
    ids.add(key);
  }
  return rows;
}
function indexPlayers(rows: Row[]) {
  const players = new Map<string, Row[]>();
  for (const row of rows) {
    const id = String(row.athlete_id);
    const group = players.get(id) ?? [];
    group.push(row);
    players.set(id, group);
  }
  return players;
}
function compareAffiliations(a: Row[], b: Row[]) {
  if (a.length > 1 || b.length > 1) return "Multiple affiliations";
  if (!a.length) return "New or missing prior record";
  if (!b.length) return "No current match";
  if (String(a[0].team_id) !== String(b[0].team_id)) return "Team changed";
  if (a[0].team_display_name !== b[0].team_display_name) return "Team renamed";
  return "Same team";
}
const compare: Report = async (params, read) => {
  const q = reviewRequest.parse(params);
  async function load(season: number) {
    const { rows } = await read(
      q.league + ".rosters",
      "season team_id team_display_name athlete_id",
      { season, [q.match]: q.id },
      250,
    );
    if (!q.conference) return membership(rows);
    const groups = await read(
      q.league + ".team_group_seasons",
      "season team_id team_id_source conference_id sources_agree",
      { season, team_id: q.id },
      10,
    );
    const first = groups.rows[0];
    const conference =
      groups.rows.length === 1 &&
      first.sources_agree === true &&
      String(first.team_id_source).toLowerCase() === "espn"
        ? first.conference_id
        : null;
    return membership(rows).map((row) => ({
      ...row,
      conference: conference ?? "Unresolved",
    }));
  }
  const before = indexPlayers(await load(q.from)),
    after = indexPlayers(await load(q.to));
  const players = new Set([...before.keys(), ...after.keys()]);
  const rows = [...players].map((athlete) => {
    const a = before.get(athlete) ?? [],
      b = after.get(athlete) ?? [];
    const list = (set: Row[]) =>
      set
        .map((r) => r.team_id + " · " + String(r.team_display_name))
        .join(", ") || "Unresolved";
    const old = a[0],
      current = b[0];
    const change = compareAffiliations(a, b);
    return {
      Athlete: athlete,
      Prior: list(a),
      Current: list(b),
      Review: change,
      ...(q.conference
        ? {
            "Prior conference": old?.conference ?? "Unresolved",
            "Current conference": current?.conference ?? "Unresolved",
          }
        : {}),
    };
  });
  const note =
    "Roster records for " +
    q.from +
    " and " +
    q.to +
    ". A missing match does not establish a departure. Check season coverage and unresolved identifiers before copying.";
  return [{ title: "Roster comparison", rows, note }];
};
export async function reviewPost(req: Request, deps: WorkspaceDeps) {
  if (
    (req.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin" ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return reportError("Use the workspace review form.", 403);
  const parsed = reviewRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return reportError("Check seasons and the ESPN identifier.", 400);
  try {
    const [panel] = await run(
      compare,
      { title: "Roster review", description: "", fields: {} },
      parsed.data,
      deps,
    );
    return reportReply(panel);
  } catch (error) {
    return error instanceof Response
      ? error
      : reportError(
          "Roster comparison is unavailable. No filters have changed.",
          503,
        );
  }
}
