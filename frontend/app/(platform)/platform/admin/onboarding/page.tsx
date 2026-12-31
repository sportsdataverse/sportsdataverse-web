import { requireOrgAdmin } from "@lib/platform/auth";
import { TERMS_VERSION } from "@lib/billing";
import { examples, tutorialSample } from "@lib/publicTutorial";
import OnboardingTest from "./OnboardingTest";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  if (!(await requireOrgAdmin())) return null;
  return <OnboardingTest revision={TERMS_VERSION} request={examples.curl} rows={tutorialSample} />;
}
