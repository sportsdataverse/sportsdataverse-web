import { createHmac } from "node:crypto";
import { decode, encode } from "next-auth/jwt";
import { z } from "zod";
import type { WorkspaceDeps } from "./workspace.ts";
import { digest, yesterday } from "./dailyDigest.ts";
import { boardSchema, blank, watchlist, type Board } from "./board.ts";
import { querySchema } from "./workspaceQuery.ts";
import { reportError, reportReply } from "./workspaceReport.ts";
import { canRank } from "./statTables.ts";
import { workspacePost } from "./workspace.ts";

const input = z.discriminatedUnion("action", [
  z.strictObject({action:z.literal("open"), token:z.string().max(400000).nullable()}),
  z.strictObject({action:z.literal("save"), board:boardSchema}),
  z.strictObject({action:z.literal("digest"), list:watchlist}),
  z.strictObject({action:z.literal("refresh"), query:querySchema}),
]);
export function boardKey(owner:string, secret:string) {
  if (!secret) throw Error("Storage unavailable");
  return "research-v1-"+createHmac("sha256",secret).update("board-index\0"+owner).digest("hex");
}

export async function boardPost(req:Request, deps:WorkspaceDeps & {secret:string;
  daily?:(day:string,list:Board["lists"][number],owner:string)=>Promise<unknown[]|null>}) {
  if (!deps.enabled || !deps.secret) return reportError("Dashboard unavailable.",404);
  if (req.headers.get("sec-fetch-site")!=="same-origin" || req.headers.get("content-type")?.split(";")[0]!=="application/json")
    return reportError("Open your dashboard to continue.",403);
  const owner = await deps.owner();
  if (!owner) return reportError("Sign in again.",401);
  const key = boardKey(owner,deps.secret);
  if (req.headers.get("x-board")!==key) return reportError("Session changed. Reload the dashboard.",403);
  const body = input.safeParse(await req.json().catch(()=>null));
  if (!body.success) return reportError("Check your dashboard limits and selections.",400);
  try {
    const response = await deps.send({owner,method:"GET",path:"/v1/me/usage"});
    const account = response.ok && await response.json();
    if (account?.owner!==owner || account.metered!==true || !canRank(account.tier)) return reportError("Hobby or higher required.",403);
    const request = body.data;
    if(request.action==="digest"){
      const portal=Array.isArray(account.features) && account.features.includes("transfer_portal");
      const day=yesterday(new Date());
      const list={...request.list,rules:request.list.rules?.filter(r=>r.topic!=="Portal"||portal)};
      if(!list.items.length||!list.rules?.length) return reportError("Select followed entries and permitted rules.",400);
      const events=await deps.daily?.(day,list,owner);
      if(!events) return reportError("Daily updates are awaiting source approval. Your saved rules stay available.",503);
      return reportReply({day,rows:digest(events,list,day,portal)});
    }
    if (request.action==="refresh") {
      if (request.query.table==="portal_entries" && (!Array.isArray(account.features) || !account.features.includes("transfer_portal")))
        return reportError("This dataset is unavailable.",403);
      return workspacePost(new Request(req.url,{method:"POST",body:JSON.stringify({action:"query",...request.query})}),
        {...deps,owner:async()=>owner});
    }
    const options = {secret:deps.secret,salt:"private-board:"+key};
    if (request.action==="save") {
      const token = await encode({...options,token:{board:request.board},maxAge:365*86400});
      if (token.length>400000) return reportError("Reduce your saved notes or watchlists.",413);
      return reportReply({token});
    }
    if (request.token===null) return reportReply(blank);
    const payload = await decode({...options,token:request.token}).catch(()=>null);
    const parsed = boardSchema.safeParse(payload?.board);
    return parsed.success ? reportReply(parsed.data) : reportError("This saved dashboard cannot be opened.",400);
  } catch { return reportError("Dashboard unavailable. Try again shortly.",503); }
}
