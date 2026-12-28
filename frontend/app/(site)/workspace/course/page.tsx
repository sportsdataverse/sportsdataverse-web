import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { lessons, lessonLink } from "@lib/coursePack";
import PageHeader from "@components/site/PageHeader";
import CoursePack from "@components/site/CoursePack";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Basketball course pack",
  robots: { index: false },
};
export default async function Course({
  searchParams,
}: {
  searchParams: Promise<{ release?: string | string[] }>;
}) {
  if (!signupEnabled() || process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS !== "1")
    notFound();
  const { release } = await searchParams;
  const lesson =
    release === undefined
      ? lessons[0]
      : lessons.find((l) => l.hash === release);
  if (!lesson) notFound();
  const owner = (await auth())?.owner;
  if (!owner)
    redirect(
      "/signin?callbackUrl=" + encodeURIComponent(lessonLink(lesson.hash)),
    );
  const grant = await ownerApi({ owner, path: "/v1/me/usage", method: "GET" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 pb-20">
      <PageHeader title="Basketball course pack">
        Choose a fixed public sample for your class. Students can sign in with a
        Free or Academic account.
      </PageHeader>
      <Link
        className="inline-flex min-h-11 items-center underline"
        href="/workspace"
      >
        Back to workspace
      </Link>
      {grant?.owner === owner && grant.metered === true ? (
        <CoursePack key={owner + lesson.hash} release={lesson.hash} />
      ) : (
        <p role="alert">Could not verify your account.</p>
      )}
    </main>
  );
}
