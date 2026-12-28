import type { WorkspaceDeps } from "../workspace.ts";
import type { Row } from "../workspaceQuery.ts";
import { canRank } from "../statTables.ts";
import { reportError } from "../workspaceReport.ts";
import type { Definition } from "./catalog.ts";

export type Plot = { x: string; y: string; label: string; points: { x: number; y: number | null; name: string; event?: string | null }[]; connect?: boolean; probability?: boolean };
export type Panel = {
  court?: { X: number; Y: number; Attempts: number; Difference: number }[];
  gameRecords?: { id: string; source: string }[];
  csv?: string;
  scenario?: string;
  sequences?: { label: string; plays: string[] }[];
  plot?: Plot;
  title: string; rows: Row[]; note?: string; curl?: string;
};
export type Report = (params: unknown, read: Reader) => Promise<Panel[]>;
type Reader = ReturnType<typeof reader>;
export function fail(message: string, status = 422): never {
  throw reportError(message, status);
}

export function reader(owner: string, deps: WorkspaceDeps) {
  const catalogs = new Map<string, string[]>();
  async function get(path: `/v1/me/${string}`) {
    const response = await deps.send({ owner, method: "GET", path });
    if (!response.ok) fail(response.status === 429 ? "Usage limit reached." : "This source is unavailable.", response.status === 429 ? 429 : 403);
    return response;
  }
  return async (dataset: string, columns: string, filters: Record<string, string | number>, limit = 5000) => {
    // Dataset, selected columns and filter keys are supplied by a server report.
    const [league, table] = dataset.split(".");
    if (!catalogs.has(league)) {
      const data = await (await get(`/v1/me/workspace/${league}/tables`)).json();
      if (!Array.isArray(data?.tables)) fail("Could not confirm coverage.", 502);
      catalogs.set(league, data.tables);
    }
    if (!catalogs.get(league)?.includes(table)) fail("This source is not in your current catalog.", 403);
    const fields = columns.split(" ");
    const query = new URLSearchParams({ select: fields.join(","), limit: String(limit) });
    for (const [key, value] of Object.entries(filters)) query.set(key, String(value));
    const path = `${league}/${table}?${query}`;
    const res = await get(`/v1/me/workspace/query/${path}`);
    const data = await res.json();
    if (!Array.isArray(data?.data) || data.next || data.next_cursor || data.data.length >= limit ||
        (typeof data.count === "number" && data.count > data.data.length)) fail("Incomplete data. Narrow the request.");
    const rows: Row[] = data.data.map((row: Row) => {
      if (!row || typeof row !== "object" || Array.isArray(row) ||
          fields.some(k => !Object.hasOwn(row, k) || (row[k] !== null && !["number", "string", "boolean"].includes(typeof row[k]))) ||
          Object.entries(filters).some(([k, v]) => String(row[k]) !== String(v))) fail("Unexpected source data.", 502);
      return Object.fromEntries(fields.map(k => [k, row[k]]));
    });
    return { rows, modified: res.headers.get("last-modified"), path };
  };
}

export async function run(report: Report, definition: Definition, params: unknown, deps: WorkspaceDeps) {
  if (!deps.enabled) fail("Workspace unavailable.", 404);
  const owner = await deps.owner();
  if (!owner) fail("Please sign in again.", 401);
  const res = await deps.send({ method: "GET", path: "/v1/me/usage", owner });
  const account = res.ok && await res.json();
  if (account?.owner !== owner || account.metered !== true || !canRank(account.tier) ||
      (definition.developer && account.tier === "plus") ||
      (definition.feature && (!Array.isArray(account.features) || !account.features.includes(definition.feature)))) {
    fail("This report is unavailable on your current plan.", 403);
  }
  return report(params, reader(owner, deps));
}

export const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
export const round = (value: number) => +value.toFixed(3);
