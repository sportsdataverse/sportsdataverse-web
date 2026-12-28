import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import StudyDesk from "@components/site/StudyDesk";
import { auth } from "@lib/auth";
import { signupEnabled, ownerApi } from "@lib/accountApi";
import { releases } from "@lib/studies/citations";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Research and game studies",
  robots: { index: false },
};
export default async function Studies({
  searchParams,
}: {
  searchParams: Promise<{ revision?: string | string[] }>;
}) {
  if (!signupEnabled() || process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS !== "1")
    notFound();
  const { revision: raw } = await searchParams;
  const revision =
    raw === undefined
      ? undefined
      : (releases.find((r) => r.digest === raw)?.digest ?? "unknown");
  const owner = (await auth())?.owner;
  if (!owner)
    redirect(
      "/signin?callbackUrl=" +
        encodeURIComponent(
          "/workspace/studies" + (revision ? "?revision=" + revision : ""),
        ),
    );
  const usage = await ownerApi({ method: "GET", path: "/v1/me/usage", owner })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (
    usage?.owner !== owner ||
    usage.metered !== true ||
    typeof usage.tier !== "string"
  )
    return (
      <p role="alert">
        Study access could not be verified.{" "}
        <Link href="/workspace">Back to workspace</Link>
      </p>
    );
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
      <PageHeader title="Research and game studies">
        Check assumptions against historical records before reporting a result.
      </PageHeader>
      <Link href="/workspace" className="underline">
        Back to workspace
      </Link>
      <StudyDesk
        key={owner + ":" + usage.tier + ":" + revision}
        tier={usage.tier}
        revision={revision}
      />
    </div>
  );
}
