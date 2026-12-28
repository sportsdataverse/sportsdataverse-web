import { z } from "zod";
import type { WorkspaceDeps } from "../workspace.ts";
import { reportError, reportReply } from "../workspaceReport.ts";
import { run, type Report } from "./read.ts";
import { catalog } from "./catalog.ts";
import { replacements } from "./replacements.ts";
import { compatibility } from "./compatibility.ts";
import { anomalies } from "./anomalies.ts";
import { development } from "./development.ts";
import { eras } from "./eras.ts";
import { reliability } from "./reliability.ts";
import { roles } from "./roles.ts";
import { games } from "./games.ts";
import { portal } from "./portal.ts";
import { probability } from "./probability.ts";
import { ratings } from "./ratings.ts";
import { skills } from "./skills.ts";
import { coaches } from "./coaches.ts";
import { continuity } from "./continuity.ts";
import { simulation } from "./simulation.ts";
import { drives } from "./drives.ts";
import { tendencies } from "./tendencies.ts";
import { championship } from "./championship.ts";
import { quality } from "./quality.ts";
import { possessions } from "./possessions.ts";
import { similarGames } from "./similarGames.ts";
import { fantasy } from "./fantasy.ts";
import { travel } from "./travel.ts";
import { resume } from "./resume.ts";
import { backtest } from "./backtest.ts";
import { power } from "./power.ts";
import { benchmarks } from "./benchmarks.ts";
import { handover } from "./handover.ts";
import { homeCourt } from "./homeCourt.ts";
import { competitive } from "./competitive.ts";
import { storylines } from "./storylines.ts";
import { mediaGuide } from "./mediaGuide.ts";
import { gameNotes } from "./gameNotes.ts";
import { meetings } from "./meetings.ts";
import { factCheck } from "./factCheck.ts";

const reports: Record<string, Report> = { factCheck, storylines, mediaGuide, gameNotes, meetings, competitive, homeCourt, handover, benchmarks, power, backtest, resume, travel, fantasy, similarGames, possessions, quality, championship, tendencies, drives, simulation, continuity, coaches, skills, ratings, probability, portal, games };

Object.assign(reports, { anomalies, compatibility, replacements, reliability, eras, development, roles });

export async function historyPost(req: Request, deps: WorkspaceDeps, reportsApproved = false, labs = false) {
  const body = await req.json().catch(() => null);
  if (typeof body?.name !== "string" || !Object.hasOwn(reports, body.name)) return reportError("Unknown report.", 400);
  if (catalog[body.name].lab && !labs) return reportError("Unknown report.", 404);
  if (body.name === "games" && !reportsApproved) return reportError("NBA.com reports require source clearance.", 403);
  try {
    const panels = await run(reports[body.name], catalog[body.name], body.params, deps);
    return reportReply({ panels });
  } catch (error) {
    if (error instanceof Response) return error;
    if (error instanceof z.ZodError) return reportError("Check the selected values and try again.", 400);
    return reportError("Unable to load this report.", 503);
  }
}
