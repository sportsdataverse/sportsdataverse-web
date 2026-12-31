import { compareRosters, type RosterSearch } from "./rosterComparison.ts";
import { continuity, type Listing } from "./rosterListings.ts";
import { roleCapacity, templates, type Pattern } from "./roleCapacity.ts";
import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { csv } from "./csvRows.ts";

export const unitChoices = ["1","2","3","4"];

function label(position:string) {
  switch (position) {
    case "PG": case "SG": case "G": return "G";
    case "PF": case "SF": case "F": return "F";
    case "C": return "C";
    case "G-F": return "GF";
    default: return "";
  }
}

export function teamDepth(rows:Listing[], pattern:Pattern, units:number) {
  const counts = new Map<number,number>();
  for (const r of rows) counts.set(r.group,1+(counts.get(r.group) ?? 0));
  const unique = rows.filter(r=>r.group>0 && counts.get(r.group)===1);
  const labels = unique.map(r=>label(r.position));
  const missing = labels.filter(v=>!v).length;
  const count = (role:string)=>labels.filter(v=>v===role).length;
  const known = roleCapacity(labels,pattern,units);
  const flexible = roleCapacity(labels.map(v=>v || "GFC"),pattern,units);
  return {
    listings:rows.length, excluded:rows.length-unique.length, missing,
    guards:count("G"), forwards:count("F"), centers:count("C"), hybrids:count("GF"),
    known, flexible, verdict:known.covered ? "Covered" : flexible.covered ? "Depends on unknown roles" : "Short",
  };
}

export function rosterDepth(input:RosterSearch | URLSearchParams) {
  const report = compareRosters(input);
  const checked = report && continuity(report);
  if (!report || !checked || ["name","sample","repeated"].some(key=>report.filters.has(key))) return null;
  function read(key:string,fallback:string) {
    const value = input instanceof URLSearchParams ? input.getAll(key) : input[key];
    if (Array.isArray(value)) return value.length>1 ? "" : value[0] ?? fallback;
    return value ?? fallback;
  }
  const code = read("pattern","2-2-1"), units = read("units","2");
  if (!Object.hasOwn(templates,code) || !unitChoices.includes(units)) return null;
  const pattern = code as Pattern;
  const query = new URLSearchParams({ ...report.selection,pattern,units });
  const sides = checked.sides.map(({side,all})=>{
    const clubs = new Map<string,Listing[]>();
    for (const r of all) {
      const group = clubs.get(r.team) ?? [];
      group.push(r);
      clubs.set(r.team,group);
    }
    const peers = [...clubs].map(([team,rows])=>({ team, ...teamDepth(rows,pattern,+units) }));
    const selected = peers.find(t=>t.team===side.team)!;
    const above = peers.filter(p=>p.known.capacity>selected.known.capacity).length;
    const equal = peers.filter(p=>p.known.capacity===selected.known.capacity).length;
    return { side, peers, selected, rank:above+1, equal, covered:peers.filter(p=>p.known.covered).length };
  });
  return { query, sides, selection:report.selection, pattern, units, path:"/data/rosters/depth?"+query };
}

export function depthCsv(params:URLSearchParams) {
  const r = rosterDepth(params);
  const mode = params.getAll("export");
  if (!r || mode.length!==1 || !["peers","checks"].includes(mode[0])) return null;
  const data = r.sides.flatMap<Record<string,unknown>>(({side,peers,selected},i)=>{
    const basis = { league:r.selection.league, side:i?"B":"A", season:side.year, pattern:r.pattern,
      units:+r.units, report:SITE+r.path, source:side.season.source.url, sha256:side.season.source.sha256,
      attribution:"ESPN via SportsDataverse", license };
    if (mode[0]==="checks") return (["known","flexible"] as const).flatMap(model=>
      selected[model].groups.map(group=>({ ...basis, team:selected.team, model, ...group })));
    return peers.map(({known,flexible,...row})=>({
      ...basis, ...row, selected:row.team===selected.team, known_units:known.capacity, flexible_units:flexible.capacity,
      short_by:known.shortage, flexible_short_by:flexible.shortage, tightest:known.tightest, removals:known.removals,
    }));
  });
  return csv(data);
}
