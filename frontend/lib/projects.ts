import { z } from "zod";
import { querySchema } from "./workspaceQuery.ts";
import type { WorkspaceDeps } from "./workspace.ts";

const title = z.string().trim().min(1).max(80);
const project = title.max(60);
const id = z.string().regex(/^[a-f0-9]{32}$/);
const action = z.discriminatedUnion("action", [
  z.object({action:z.literal("list")}),
  z.object({action:z.literal("save"), name:title, project, query:querySchema}),
  z.object({action:z.literal("rename"), name:title, project, id}),
  z.object({action:z.literal("delete"), id}),
]);
const saved = z.object({ name:title, project, id, query:querySchema });
export type Saved = z.infer<typeof saved>;
const library = z.object({limit:z.number().int().positive(), items:z.array(saved)});

export async function projectsPost(req: Request, deps: WorkspaceDeps) {
  const reply = (value: unknown, status: number) => Response.json(value, {status, headers: {"Cache-Control":"private, no-store"}});
  if (!deps.enabled) return reply({}, 404);
  const owner = await deps.owner();
  if (!owner) return reply({message:"Sign in again."}, 401);
  const input = action.safeParse(await req.json().catch(() => null));
  if (!input.success) return reply({message:"Check the project, name and filters."}, 400);
  try {
    const response = await deps.send({method:"POST", path:"/v1/me/projects", owner, body:input.data});
    if (response.status === 409) return reply({message:"Storage full. Remove a query or upgrade your plan."}, 409);
    if (!response.ok) return reply({message:"Could not access saved queries."}, response.status);
    const data = library.parse(await response.json());
    if (input.data.action === "save") deps.track?.(owner, "save");
    return reply(data, 200);
  } catch {
    return reply({message:"Could not confirm the update. Refresh your saved queries."}, 503);
  }
}
