import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MDXContent from "@lib/MDXContent";
import pageMeta from "@content/meta";
import { MdxRenderer } from "@components/mdx/MdxRenderer";
import StaticProse from "@components/site/StaticProse";
import { signupEnabled } from "@lib/accountApi";

export function generateMetadata(): Metadata {
  const draft = signupEnabled();
  return {
    title: pageMeta.privacy.title || "Privacy Policy",
    description: pageMeta.privacy.description,
    keywords: pageMeta.privacy.keywords,
    // The draft text stays out of search until counsel signs off. Not a literal `index: false`:
    // lib/sitemap.ts matches that text and would drop /privacy even with the flag off.
    ...(draft && { robots: { index: !draft } }),
  };
}

export default function PrivacyPage() {
  const raw = new MDXContent("static_pages").getRawSource(
    // The draft (accounts, API, payments) shows only behind the preview flag until counsel signs off.
    signupEnabled() ? "privacy-policy-draft" : "privacy-policy",
    true,
  );
  if (!raw) notFound();
  return (
    <StaticProse title={raw.meta.title} description={raw.meta.excerpt}>
      <MdxRenderer source={raw.content} />
    </StaticProse>
  );
}
