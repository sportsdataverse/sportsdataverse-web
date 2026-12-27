import { z } from "zod";
import { reportAccess, reportError, reportReply } from "./workspaceReport.ts";
import type { WorkspaceDeps } from "./workspace.ts";

const request = z.object({
  league: z.enum(["mbb", "wbb"]),
  season: z.number().int().min(2006).max(2100),
  view: z.enum(["portal", "impact"]),
}).strict();

const season = z.number().int();
const portal = z.object({
  season, source: z.string(), name: z.string().nullable(), from_school: z.string().nullable(),
  to_school: z.string().nullable(), status: z.string().nullable(),
});
// Model fields follow sportsdataverse-py mbb_transfer_impact. Never join
// source-specific portal school keys directly to ESPN team IDs.
const impact = z.object({
  season, model_version: z.string(), team_id: z.string().min(1), transfers_in: z.number().int().nonnegative(),
  transfers_out: z.number().int().nonnegative(), net_transfer_talent: z.number().nullable(),
  prior_adj_em: z.number().nullable(), pred_em_delta: z.number().nullable(),
});

export type ApprovedVersions = Partial<Record<"mbb" | "wbb", string>>;

export async function transferPost(req: Request, deps: WorkspaceDeps, versions: ApprovedVersions) {
  const parsed = request.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reportError("Choose a league, season and view.", 400);
  const { league, season, view } = parsed.data;
  try {
    const account = await reportAccess(deps, "transfer_portal");
    if (account instanceof Response) return account;
    const params = new URLSearchParams({season: String(season)});
    if (view === "impact") {
      const version = versions[league]?.trim();
      if (!version || !account.developer || !account.features.has("transfer_fit")) {
        return reportError("Destination comparisons are unavailable.", 403);
      }
      params.set("select", Object.keys(impact.shape).join(","));
      const result = await account.read(league, "transfer_impact", params, 1000);
      if (result instanceof Response) return result;
      const validated = z.array(impact).safeParse(result.rows);
      if (!validated.success || result.more || validated.data.some(r => r.season !== season || r.model_version !== version) ||
          new Set(validated.data.map(r => r.team_id)).size !== validated.data.length) {
        return reportError("The impact source is incomplete or inconsistent.", 502);
      }
      return reportReply({ version, rows: validated.data.map(r => ({
        "Team ID": r.team_id, In: r.transfers_in, Out: r.transfers_out,
        "Net transfer talent": r.net_transfer_talent, "Previous margin": r.prior_adj_em,
        "Projected change": r.pred_em_delta,
      })) });
    }
    params.set("select", Object.keys(portal.shape).join(","));
    const result = await account.read(league, "portal_entries", params, 5000);
    if (result instanceof Response) return result;
    const validated = z.array(portal).safeParse(result.rows);
    if (!validated.success || validated.data.some(r => r.season !== season)) return reportError("Unexpected portal data.", 502);
    return reportReply({ more: result.more, rows: validated.data.map(r => ({
      Player: r.name, From: r.from_school, Destination: r.to_school, Status: r.status, Source: r.source,
    })) });
  } catch {
    return reportError("Transfer data is temporarily unavailable.", 503);
  }
}
