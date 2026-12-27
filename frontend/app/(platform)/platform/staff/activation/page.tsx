import { requireStaff } from "@lib/platform/auth";
import { activationReport } from "@lib/activation";
import { analyticsEnabled } from "@lib/activationServer";
import ActivationTable from "./ActivationTable";

export const metadata = { title: "Activation" };
export const dynamic = "force-dynamic";

export default async function ActivationPage() {
  if (!(await requireStaff())) return null;
  if (!analyticsEnabled()) return <p>Workspace activation tracking is off.</p>;
  let rows;
  try {
    const { connectToDatabase } = await import("@lib/mongodb");
    rows = await activationReport((await connectToDatabase()).db);
  } catch {
    return <p role="alert">Workspace activity is unavailable. Try again later.</p>;
  }
  return <section className="space-y-4">
    <h1 className="font-display text-2xl font-bold">Workspace activation</h1>
    <p className="text-sm text-muted-foreground">
      Each account counts once per action under its first observed plan. Queries include player tables.
      Exports count CSV download clicks and accepted season downloads. Records expire after 90 days of inactivity.
    </p>
    <ActivationTable rows={rows} />
    <p className="text-sm text-muted-foreground">
      The return rate includes accounts whose first query was at least seven days ago.
      A return is another successful query, save or export from 24 hours through seven days after that query.
      A dash means no account in that cohort has completed the window.
    </p>
  </section>;
}
