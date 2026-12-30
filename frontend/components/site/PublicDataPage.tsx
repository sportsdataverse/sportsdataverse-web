import Link from "next/link";
import PageHeader from "./PageHeader";

const destinations = {
  catalog: "Dataset catalog",
  availability: "Data availability",
  lookup: "Lookup",
  releases: "Open releases",
  tutorial: "API tutorial",
  quality: "Release quality",
  models: "Model cards",
  sql: "SQL explorer",
  embeds: "Chart embeds",
  guide: "Product guide",
};

export const textLink = "font-medium text-primary underline underline-offset-4";
export const control = "w-full rounded-md border bg-background px-3 py-2 text-sm";
export const panel = "min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-6";

export default function PublicDataPage({ current, title, intro, children }: {
  current: keyof typeof destinations; title: string; intro: string; children: React.ReactNode;
}) {
  // Keep the first controls close to the heading on small screens. These
  // data-heavy pages also avoid prefetching every sibling in the navigation.
  const compact = current === "catalog" || current === "quality" || current === "availability";
  return <div className={"mx-auto max-w-6xl space-y-6 px-4 pb-20" +
    (compact ? " max-sm:space-y-3 max-sm:[&_[data-page-header]]:pt-5 max-sm:[&_h1]:text-4xl" : "")}>
    <PageHeader title={title}>{intro}</PageHeader>
    <nav aria-label="Public data" className={"flex flex-wrap gap-x-5 gap-y-3 border-b pb-4 text-sm" +
      (compact ? " max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:whitespace-nowrap max-sm:pb-0 max-sm:[&>a]:py-3 max-sm:[&>a]:focus-visible:-outline-offset-2" : "")}>
      {Object.entries(destinations).map(([slug, label]) =>
        <Link key={slug} prefetch={compact ? false : null} href={"/data/" + slug} aria-current={current === slug ? "page" : undefined}
          className={current === slug ? "font-semibold" : textLink}>{label}</Link>)}
    </nav>
    {children}
  </div>;
}
