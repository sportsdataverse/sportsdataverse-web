import type { Metadata } from "next";
import { requireOrgMember } from "@lib/platform/auth";
import { listDbStatuses } from "@lib/platform/dbStatus";
import DatabaseClient from "./DatabaseClient";

export const metadata: Metadata = { title: "Database" };

export default async function PlatformDatabasePage() {
  if (!(await requireOrgMember())) return null;
  const statuses = await listDbStatuses().catch(() => []);
  // one clock for the server render and hydration (heartbeatBadge)
  // eslint-disable-next-line react-hooks/purity -- a request-time server component, rendered once per request
  return <DatabaseClient statuses={statuses} now={Date.now()} />;
}
