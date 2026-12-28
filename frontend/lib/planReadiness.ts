import { signupEnabled } from "./accountApi";
import { graphFlags } from "./graphqlWorkbench";
import { configuredFeed } from "./liveSource";
import { planCatalog, verifiedCatalog } from "./planCatalog";
export async function planReadiness() {
  const plans = await planCatalog();
  const ready = {
    catalog: verifiedCatalog(plans),
    workspace: signupEnabled(),
    ...graphFlags(),
    feed: Boolean(configuredFeed()?.leagues.length),
  };
  return { plans, ready };
}
