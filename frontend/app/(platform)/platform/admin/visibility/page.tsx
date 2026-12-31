import { requireOrgAdmin } from "@lib/platform/auth";
import { visibility, visitors } from "@lib/visibilityPreview";
import VisibilityPreview from "@components/platform/VisibilityPreview";

export const dynamic = "force-dynamic";

export default async function VisibilityPage() {
  if (!(await requireOrgAdmin())) return null;
  return <VisibilityPreview decisions={visitors.map(v => visibility(v.viewer, process.env))} />;
}
