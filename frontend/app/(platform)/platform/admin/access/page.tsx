import PersonaComparison from "@components/platform/PersonaComparison";
import { readPair, scenarioLink, type PersonaQuery } from "@lib/personaComparison";
import { requireOrgAdmin } from "@lib/platform/auth";
import { accessPreview } from "@lib/accessPreview";
import { planReadiness } from "@lib/planReadiness";
import AccessPreview from "@components/platform/AccessPreview";

export const dynamic = "force-dynamic";

export default async function AccessPage({ searchParams }: { searchParams: Promise<PersonaQuery> }) {
  if (!(await requireOrgAdmin())) return null;
  const { plans, ready } = await planReadiness();
  const pair = readPair(await searchParams);
  return <>
    <AccessPreview accounts={accessPreview(plans, ready)} />
    <PersonaComparison key={scenarioLink(pair)} initial={pair} readiness={ready} />
  </>;
}
