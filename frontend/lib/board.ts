import { z } from "zod";
import { initialQuery, leagueNames, querySchema, type Row } from "./workspaceQuery.ts";

const label = z.string().trim().min(1).max(80);
const entity = z.strictObject({
  league:z.enum(leagueNames), kind:z.enum(["player","team"]), id:z.string().regex(/^[0-9]{1,20}$/), label,
});
const panel = z.strictObject({ id:z.uuid(), name:label, query:querySchema, note:z.string().max(1200) });
export type Entity = z.infer<typeof entity>;
export type Panel = z.infer<typeof panel>;
export const identity = (item:Entity) => [item.league,item.kind,item.id].join(":");
const unique = (ids:string[]) => new Set(ids).size === ids.length;
export const topics = ["Injury","Portal","Rating","Role","Depth","Workload","Season high"] as const;
export const rule = z.strictObject({
  topic:z.enum(topics), minimum:z.number().positive().max(10000),
});
export type Rule = z.infer<typeof rule>;
export const watchlist = z.strictObject({
  rules:z.array(rule).max(topics.length).refine(rows=>unique(rows.map(r=>r.topic))).optional(),
  id:z.uuid(), name:label, items:z.array(entity).max(50).refine(items=>unique(items.map(identity))),
});
export const boardSchema = z.strictObject({
  layout:z.enum(["columns","stack"]),
  panels:z.array(panel).max(12).refine(rows=>unique(rows.map(r=>r.id))),
  lists:z.array(watchlist).max(10).refine(rows=>unique(rows.map(r=>r.id)) && unique(rows.map(r=>r.name.toLowerCase()))),
});
export type Board = z.infer<typeof boardSchema>;
export const blank: Board = {layout:"columns",panels:[],lists:[]};

export function follow(items: Entity[], item: Entity) {
  const parsed = entity.parse(item);
  return [...items.filter(row=>identity(row)!==identity(parsed)),parsed];
}

export function matches(rows:Row[], league: Entity["league"], items?:Entity[], table?:string) {
  if (items && table && !["player_box","team_box","schedule","passing","rushing","receiving","rosters","team_season_stats","player_season_stats"].includes(table)) return [];
  if (!items) return rows;
  const allowed = new Set(items.filter(i=>i.league===league).map(identity));
  // These fields use the ESPN ID namespace. Never join on a display name or jersey number.
  return rows.filter(row => ["athlete_id","team_id","home_team_id","away_team_id"].some(field => {
    const value = row[field];
    if (typeof value !== "string" && !Number.isSafeInteger(value)) return false;
    return allowed.has([league,field==="athlete_id"?"player":"team",String(value)].join(":"));
  }));
}

const year = String(new Date().getUTCFullYear()-1);
export const templates = [
  ["Quarterback research","nfl","passing"], ["Tournament scouting","mbb","schedule"],
  ["Transfer activity","mbb","portal_entries"], ["Player development","nba","player_box"],
].map(([name,league,table])=>({name,query:{...initialQuery(league as Entity["league"],table),column:"season",value:year}}));
