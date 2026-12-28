import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { evidenceAccess } from "@lib/workspaceEvidence";
import PageHeader from "@components/site/PageHeader";
import ClientKit from "@components/site/ClientKit";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Developer toolkit",
  robots: { index: false },
};
export default async function Toolkit() {
  if (!signupEnabled() || process.env.SDV_CLIENTS !== "1") notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Ftoolkit");
  const usage = await ownerApi({ owner, path: "/v1/me/usage", method: "GET" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
      <PageHeader title="Developer toolkit">
        Check the shape of a response and refresh a local spreadsheet.
      </PageHeader>
      <Link
        className="inline-flex min-h-11 items-center underline"
        href="/workspace"
      >
        Back to workspace
      </Link>
      {evidenceAccess(usage, owner) === "available" ? (
        <ClientKit key={owner} />
      ) : (
        <p role="alert">Check your Developer access and remaining quota.</p>
      )}
    </div>
  );
}
