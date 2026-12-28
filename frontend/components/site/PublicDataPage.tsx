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
  return <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
    <PageHeader title={title}>{intro}</PageHeader>
    <nav aria-label="Public data" className="flex flex-wrap gap-x-5 gap-y-3 border-b pb-4 text-sm">
      {Object.entries(destinations).map(([slug, label]) =>
        <Link key={slug} href={"/data/" + slug} aria-current={current === slug ? "page" : undefined}
          className={current === slug ? "font-semibold" : textLink}>{label}</Link>)}
    </nav>
    {children}
  </div>;
}
