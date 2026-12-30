import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import ApiDocsClient from "@components/api-docs/ApiDocsClient";
import PageHeader from "@components/site/PageHeader";
import { isFlagOn } from "@lib/flagGate";
import { audience } from "@lib/flags";

// The public Data API reference (S7, ACC-2026-0161), behind the `api_docs` flag (lib/flags.ts):
// off, it forwards to the members' /platform/api-docs (sdv-db's /docs and /redoc point here,
// so old bookmarks keep landing on a reference). It lists the customer routes only; sdv-db leaves admin, key,
// ingest and site-only routes out of this spec. Org members see every route on /platform/api-docs.
export async function generateMetadata(): Promise<Metadata> {
  if (!(await isFlagOn("api_docs"))) return {};
  // Search engines see it, and lib/sitemap.ts lists it, once the flag is on for everyone.
  return {
    title: "API reference",
    description: "Every SportsDataverse Data API endpoint: parameters, responses and a try-it-out console.",
    ...(audience("api_docs").everyone ? {} : { robots: { index: false } }),
  };
}

export const dynamic = "force-dynamic";

export default async function ApiDocsPage() {
  if (!(await isFlagOn("api_docs"))) redirect("/platform/api-docs");
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <PageHeader title="API reference">
        Every Data API endpoint you can call with a key: parameters, responses and a
        try-it-out console.
      </PageHeader>
      <p className="my-5"><Link className="text-primary underline" href="/data/tutorial">Try the first query tutorial</Link></p>
      {(await isFlagOn("graphql_docs")) && (
        <p className="my-5"><Link className="text-primary underline" href="/api-docs/graphql">Ask for several things in one request with GraphQL</Link></p>
      )}
      <ApiDocsClient />
    </div>
  );
}
