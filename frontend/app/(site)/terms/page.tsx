import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MDXContent from "@lib/MDXContent";
import { MdxRenderer } from "@components/mdx/MdxRenderer";
import StaticProse from "@components/site/StaticProse";
import { signupEnabled } from "@lib/accountApi";

// Read the sign-up switch on each request. Built ahead, the page could keep a build-time "off" for an hour
// while checkout asks buyers to agree to it.
export const dynamic = "force-dynamic";

// The draft's title and description stay off the flag-off 404 too.
export function generateMetadata(): Metadata {
  if (!signupEnabled()) return {};
  return {
    title: "Terms of Use",
    description: "The terms for using sportsdataverse.org, your account and the SportsDataverse API, including the acceptable-use rules.",
    // Draft until counsel signs off: drop this line when the draft notice comes out.
    robots: { index: false },
  };
}

export default function TermsPage() {
  // Draft until counsel signs off: preview flag only.
  if (!signupEnabled()) notFound();
  const raw = new MDXContent("static_pages").getRawSource("terms-of-use");
  if (!raw) notFound();
  return (
    <StaticProse title={raw.meta.title} description={raw.meta.excerpt}>
      <MdxRenderer source={raw.content} />
    </StaticProse>
  );
}
