import { requireOrgAdmin } from "@lib/platform/auth";
import { accessPreview } from "@lib/accessPreview";
import { planReadiness } from "@lib/planReadiness";
import AccessPreview from "@components/platform/AccessPreview";

export const dynamic = "force-dynamic";

export default async function AccessPage() {
  if (!(await requireOrgAdmin())) return null;
  const { plans, ready } = await planReadiness();
  return <AccessPreview accounts={accessPreview(plans, ready)} />;
}
