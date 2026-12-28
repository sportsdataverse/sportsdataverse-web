import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { evidenceAccess } from "@lib/workspaceEvidence";
import { comparisons, example } from "@lib/revisionView";
import PageHeader from "@components/site/PageHeader";
import CorrectionInbox from "@components/site/CorrectionInbox";
import ResultTable from "@components/site/ResultTable";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Box score revisions",
  robots: { index: false },
};
function changes() {
  const raw = process.env.SDV_REVISION_SNAPSHOTS;
  if (raw && raw.length > 120000) return [];
  try {
    return comparisons(raw ? JSON.parse(raw) : example, Date.now());
  } catch {
    return [];
  }
}
export default async function RevisionPage() {
  if (!signupEnabled() || process.env.SDV_REVISIONS !== "1") notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Frevisions");
  const grant = await ownerApi({ method: "GET", path: "/v1/me/usage", owner })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  const access = evidenceAccess(grant, owner);
  if (access !== "available")
    return (
      <p role="alert">
        An eligible Developer account is required.{" "}
        <Link href="/workspace">Back to workspace</Link>
      </p>
    );
  const list = changes();
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pb-20">
      <PageHeader title="Box score revisions">
        Compare successive releases of the same player line. Coverage gaps
        indicate missing measurements.
      </PageHeader>
      <Link href="/workspace" className="underline">
        Back to workspace
      </Link>
      {["scale","team","commercial"].includes(grant.tier) && list.some(v=>v.nba) &&
        <CorrectionInbox key={owner} changes={list}/>}
      {!list.length && <p>No approved revision pair is available.</p>}
      {list.map((v, i) => (
        <details key={i} open={i === 0} className="rounded-lg border p-4">
          <summary className="cursor-pointer font-semibold">
            {v.day} · {v.label} · {v.from} → {v.to}
          </summary>
          <p className="my-3 text-sm">
            {v.source} · {v.reason} · {v.start} → {v.end}
          </p>
          {v.rows.length ? (
            <ResultTable rows={v.rows} />
          ) : (
            <p>No comparable fields in these releases.</p>
          )}
        </details>
      ))}
    </div>
  );
}
