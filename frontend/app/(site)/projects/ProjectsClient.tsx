"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import Project from "@components/Project";
import PageHeader from "@components/site/PageHeader";
import { textLink } from "@components/site/PublicDataPage";
import type { ProjectType } from "@lib/types";
import { projectCards } from "@lib/projectCards";
import { projectIndex, projectLink, projectOptions, selectProjects } from "@lib/projectFilters";

const control = "mt-1 block w-full min-h-11 rounded-md border border-input bg-background px-3 text-base";
const action = textLink + " inline-flex min-h-11 items-center text-sm";

export default function ProjectsClient({ projects, error }: { projects: ProjectType[]; error: boolean }) {
  const initial = projectOptions(useSearchParams());
  const catalog = useMemo(() => projectIndex(projectCards(error ? null : projects)), [projects, error]);
  return <Directory key={projectLink(initial)} initial={initial} catalog={catalog} examples={error} />;
}

function Directory({ initial, catalog, examples }: {
  initial: ReturnType<typeof projectOptions>; catalog: ReturnType<typeof projectIndex>; examples: boolean;
}) {
  const search = useRef<HTMLInputElement>(null);
  const [filters, set] = useState(initial);
  const matches = selectProjects(catalog, filters);
  const label = examples ? "examples" : "projects";
  const unknown = filters.tool && !catalog.options.some(([key]) => key === filters.tool);
  const href = projectLink(filters);

  return <section className="mx-auto max-w-4xl space-y-6 px-4 pb-16">
    <PageHeader title="Projects">
      Explore community projects by tool or topic. Look for a preview to try a project in your browser.
    </PageHeader>
    {examples && <p className="border-l-2 border-primary pl-3 text-sm">
      The community directory is temporarily unavailable. Showing two SportsDataverse examples.
      {" "}<a href={href} className={action}>Retry directory</a>
    </p>}
    <form action="/projects#results" role="search" aria-label="Find projects" className="space-y-2">
      <div className="grid items-end gap-3 text-sm font-medium sm:grid-cols-2 md:grid-cols-[2fr_1fr_1fr]">
        <label className="min-w-0">Search projects
          <input ref={search} type="search" name="q" className={control} maxLength={120}
            placeholder="Name, topic or tools" value={filters.q} aria-controls="results"
            onChange={e => set({ ...filters, q:e.target.value })}
            onKeyDown={e => { if (e.key === "Escape" && !e.nativeEvent.isComposing) {
              e.preventDefault(); set({ ...filters, q:"" });
            } }} />
        </label>
        <label className="min-w-0">Tool or tag
          <select className={control} value={filters.tool} name="tool" aria-controls="results"
            onChange={e => set({ ...filters, tool:e.target.value })}>
            <option value="">All tools</option>
            {unknown && <option value={filters.tool}>{filters.tool} (unavailable)</option>}
            {catalog.options.map(([key, value]) => <option key={key} value={key}>{value}</option>)}
          </select>
        </label>
        <label className="min-w-0">Order by
          <select name="sort" className={control} value={filters.alpha ? "name" : ""} aria-controls="results"
            onChange={e => set({ ...filters, alpha:e.target.value === "name" })}>
            <option value="">Newest first</option>
            <option value="name">Name A to Z</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-5">
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={filters.preview} name="preview" value="yes" aria-controls="results"
            onChange={e => set({ ...filters, preview:e.target.checked })} />
          With a preview
        </label>
        <a className={action} href={href+"#results"}>Link to results</a>
        <button type="button" className={action}
          onClick={() => { set(projectOptions(new URLSearchParams())); search.current?.focus(); }}>Reset filters</button>
        <a className={action} href="#results">Jump to results</a>
      </div>
    </form>
    <section id="results" tabIndex={-1} aria-label="Project results" className="grid grid-cols-1 scroll-mt-24 gap-4">
      <p role="status" className="text-sm text-muted-foreground">
        {matches.length} of {catalog.entries.length} {label}
        {!catalog.entries.length ? " · No projects are listed yet." :
          !matches.length ? " · No matches. Try removing a filter." : ""}
      </p>
      {matches.map(({ row, i }) => <Project key={row.id ?? i} project={row} />)}
    </section>
    <Link prefetch={false} href="/projects/manage" className={action}>Organization members can add a project →</Link>
  </section>;
}
