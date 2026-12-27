import { allocation, alternative, planFor } from "./staffPlan.ts";
import { z } from "zod";
import type { WorkspaceDeps } from "./workspace.ts";
import type { ApprovedVersions } from "./transferReport.ts";
import { reportError, reportReply } from "./workspaceReport.ts";

const identifier = z.string().min(1).max(120);
const name = z.string().trim().min(1).max(120);
const note = z.string().trim().max(4000);
const revision = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER - 1);
const request = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("rotate"), id: z.uuid(), revision, input: allocation }),
  z.strictObject({ action: z.literal("plan"), id: z.uuid(), revision, input: alternative }),
  z.strictObject({ action: z.literal("read"), id: z.uuid() }),
  z.strictObject({ action: z.literal("save"), id: z.uuid(), revision, note }),
  z.strictObject({ action: z.literal("export"), id: z.uuid() }),
]);

// Only the trusted organization service may supply a scoped report. Store
// membership, model approvals and source dates outside browser-controlled fields.
const grant = z.object({
  owner: identifier, organization: identifier, id: z.uuid(), role: z.enum(["viewer", "editor"]),
  active: z.literal(true), expiresAt: z.iso.datetime(), exportAllowed: z.boolean(),
  opponent: name, teamId: identifier, league: z.enum(["mbb", "wbb"]), season: z.number().int(),
  revision, note,
  lineups: z.object({
    asOf: z.iso.date(), approved: z.literal(true),
    rows: z.array(z.object({
      team_id: identifier, season: z.number().int(),
      player_1: name, player_2: name, player_3: name, player_4: name, player_5: name,
      poss: z.number().nonnegative(), net_rtg: z.number().nullable(),
    })).max(500),
  }),
  transfer: z.unknown().optional(),
  planning: z.unknown().optional(),
});
const transfer = z.object({
  approved: z.literal(true), asOf: z.iso.date(), team_id: identifier, season: z.number().int(),
  model_version: identifier, transfers_in: z.number().int().nonnegative(),
  transfers_out: z.number().int().nonnegative(), pred_em_delta: z.number().nullable(),
});
const account = z.object({
  owner: identifier, tier: z.literal("commercial"), features: z.array(z.string()),
});

export type ReportStore = {
  // Recheck the contract and the named member on every read and atomically
  // repeat those checks with revision and editor role at write time.
  read: (owner: string, id: string) => Promise<unknown>;
  save: (scope: { owner: string; organization: string; id: string; revision: number; note: string }) => Promise<boolean>;
};

export function prepare(raw: unknown, owner: string, id: string, features: string[], versions: ApprovedVersions, now: Date) {
  const result = grant.safeParse(raw);
  if (!result.success) return null;
  const g = result.data;
  const today = now.toISOString().slice(0, 10);
  if (!Number.isFinite(Date.parse(g.expiresAt)) || g.owner !== owner || g.id !== id || Date.parse(g.expiresAt) <= now.getTime() || g.lineups.asOf > today ||
      g.lineups.rows.some(r => r.team_id !== g.teamId || r.season !== g.season)) return null;

  const impact = transfer.safeParse(g.transfer);
  const t = impact.success && impact.data;
  const visible = t && features.includes("transfer_portal") && features.includes("transfer_fit") &&
    t.model_version === versions[g.league]?.trim() && t.team_id === g.teamId &&
    t.season === g.season && t.asOf <= today;
  // Shared notes may refer to the transfer model. Withhold them alongside
  // an unavailable source, even if a previously approved viewer has a link.
  const plan = t && visible ? planFor(g.planning, g, t.model_version, today) : null;
  const complete = (g.transfer == null || !!visible) && (g.planning == null || !!plan);
  const report = {
    planning: plan?.details ?? null,
    opponent: g.opponent, league: g.league, season: g.season,
    revision: g.revision, note: complete ? g.note : null,
    editable: complete && g.role === "editor", exportable: complete && g.exportAllowed && !plan,
    asOf: g.lineups.asOf, rows: g.lineups.rows.map(r => ({
      Lineup: [r.player_1, r.player_2, r.player_3, r.player_4, r.player_5].join(" · "),
      Possessions: r.poss, "Net rating": r.poss ? r.net_rtg : null,
    })),
    impact: t && visible ? {
      asOf: t.asOf, version: t.model_version,
      rows: [{ In: t.transfers_in, Out: t.transfers_out, "Projected change": t.pred_em_delta }],
    } : null,
  };
  return { organization: g.organization, report, plan };
}

export type ScoutingReport = NonNullable<ReturnType<typeof prepare>>["report"];

type Deps = WorkspaceDeps & { store?: ReportStore; versions: ApprovedVersions };

export async function scoutingPost(req: Request, deps: Deps) {
  const unavailable = () => reportError("Report unavailable.", 404);
  if (!deps.enabled || !deps.store) return unavailable();
  if (req.headers.get("sec-fetch-site") !== "same-origin" ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json") return reportError("Invalid request.", 403);
  const body = request.safeParse(await req.json().catch(() => null));
  if (!body.success) return reportError("Check the report link and note length.", 400);
  const input = body.data;
  try {
    const owner = await deps.owner();
    if (!owner) return reportError("Sign in again.", 401);
    const usage = await deps.send({ owner, method: "GET", path: "/v1/me/usage" });
    const plan = account.safeParse(usage.ok ? await usage.json() : null);
    if (!plan.success || plan.data.owner !== owner) return unavailable();
    const raw = await deps.store.read(owner, input.id);
    const result = prepare(raw, owner, input.id, plan.data.features, deps.versions, new Date());
    if (!result) return unavailable();
    const { organization, report } = result;
    if (input.action === "rotate") {
      if (!report.editable || !result.plan || input.revision !== report.revision ||
          input.input.version !== report.planning?.version || !report.planning.rotation) return unavailable();
      const rows = result.plan.rotate(input.input);
      return rows ? reportReply(rows) : reportError("Allocate 40 regulation minutes within each player’s approved capacity.", 422);
    }
    if (input.action === "plan") {
      if (!report.editable || !result.plan || input.revision !== report.revision) return unavailable();
      const proposal = result.plan.calculate(input.input);
      return proposal ? reportReply(proposal) : unavailable();
    }
    if (input.action === "save") {
      if (!report.editable) return unavailable();
      if (input.revision !== report.revision || !(await deps.store.save({
        owner, id: input.id, organization, revision: input.revision, note: input.note,
      }))) return reportError("The report changed. Copy your draft and reload.", 409);
      return reportReply({ saved: true });
    }
    if (input.action === "export") {
      if (!report.exportable) return unavailable();
      return Response.json(report, { headers: {
        "Cache-Control": "private, no-store", "Content-Disposition": 'attachment; filename="scouting-report.json"',
      } });
    }
    return reportReply(report);
  } catch {
    return reportError("Unable to load this report.", 503);
  }
}
