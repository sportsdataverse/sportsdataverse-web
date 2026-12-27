import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import Link from "next/link";
import { signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import Scouting from "@components/site/Scouting";

export const metadata = { title: "Opponent report", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ScoutingPage({params}: {params: Promise<{id: string}>}) {
  const { id } = await params;
  if (process.env.SDV_SCOUTING_PILOT !== "1" || !signupEnabled() || !z.uuid().safeParse(id).success) notFound();
  if (!(await auth())?.owner) redirect("/signin?callbackUrl=" + encodeURIComponent("/workspace/scouting/" + id));
  return <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 pb-20">
    <Link href="/workspace" className="underline">Data workspace</Link>
    <Scouting key={id} id={id}/>
  </div>;
}
