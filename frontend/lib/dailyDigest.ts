import { z } from "zod";
import { identity, topics, type Board } from "./board.ts";

const amount = z.number().min(-1000000).max(1000000);
const status = z.enum(["Available","Questionable","Doubtful","Out","Injured reserve","Entered","Committed","Withdrawn"]);
const event = z.object({
  day:z.iso.date(), entity:z.string(), topic:z.enum(topics),
  approved:z.literal(true), completed:z.literal(true), namespace:z.literal("espn"),
  before:z.union([amount,status,z.null()]), after:z.union([amount,status]),
  version:z.string().regex(/^[a-zA-Z0-9._-]{1,40}$/),
});
const injuries = new Set(["Available","Questionable","Doubtful","Out","Injured reserve"]);
type List = Board["lists"][number];
export const yesterday = (now:Date) => new Date(now.getTime()-86400000).toISOString().slice(0,10);

export function digest(raw:unknown[], list:List, day:string, portal:boolean) {
  const names = new Map(list.items.map(item=>[identity(item),item.label]));
  const rows = new Map<string,{Name:string;Change:string;Previous:string|number|null;Current:string|number;Version:string}>();
  for (const input of raw) {
    const data=event.safeParse(input);
    if(!data.success) continue;
    const {entity,topic,before,after,version}=data.data;
    const rule=list.rules?.find(r=>r.topic===topic);
    const name=names.get(entity);
    if(!name || !rule || data.data.day!==day || before===after) continue;
    if(topic==="Portal" || topic==="Injury") {
      if(topic==="Portal" && !portal) continue;
      const valid = (value:unknown) => typeof value==="string" && injuries.has(value)===(topic==="Injury");
      if(!valid(after) || (before!==null && !valid(before))) continue;
    } else {
      if(typeof before!=="number" || typeof after!=="number" || Math.abs(after-before)<rule.minimum) continue;
      if(topic==="Season high" && after<=before) continue;
    }
    const key=entity+"/"+topic;
    const previous=rows.get(key);
    if(previous && (previous.Version!==version || previous.Previous!==before || previous.Current!==after))
      throw Error("Conflicting daily summaries");
    rows.set(key,{Name:name,Change:topic,Previous:before,Current:after,Version:version});
  }
  return [...rows.values()];
}

// A trusted publisher supplies one approved close per entity, topic and UTC
// date. Never poll live data, take a feed URL or accept event rows from a client.
export async function dailySource(day:string, list:List, owner:string) {
  if(process.env.SDV_DAILY_DIGEST!=="1")return null;
  const { connectToDatabase } = await import("./mongodb.ts");
  const { db } = await connectToDatabase();
  const rows = await db.collection("workspace_daily_updates").find({
    day, owner, approved:true, completed:true, namespace:"espn",
    entity:{$in:list.items.map(identity)},topic:{$in:(list.rules??[]).map(r=>r.topic)},
  },{projection:{_id:0,day:1,entity:1,topic:1,before:1,after:1,version:1,approved:1,completed:1,namespace:1}})
    .limit(351).toArray();
  if(rows.length>350)throw Error("Incomplete day");
  return rows;
}
