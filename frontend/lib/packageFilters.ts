export const resources = {
  all: "Any resource", docsHref: "Documentation", sourceHref: "Source code",
  dataRepoHref: "Data repository", sheet: "PDF cheat sheet", cran: "CRAN record",
} as const;
export const languages = ["Python", "R", "Node.js"];
export type DirectoryFilters = { q: string; language: string; has: keyof typeof resources };
export const defaults: DirectoryFilters = { q: "", language: "", has: "all" };

export function directoryFilters(params: Record<string, string | string[] | undefined>): DirectoryFilters {
  const { language, has } = params;
  const q = params.q ?? params["package-search"];
  return {
    q: typeof q === "string" ? q.replace(/[\r\n]/g, " ").slice(0, 120) : "",
    language: typeof language === "string" && languages.includes(language) ? language : "",
    has: typeof has === "string" && Object.hasOwn(resources, has) ? has as DirectoryFilters["has"] : "all",
  };
}

export function packageLink({ q, language, has }: DirectoryFilters) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (language) params.set("language", language);
  if (has !== "all") params.set("has", has);
  return "/packages" + (params.size ? "?" + params : "") + "#directory";
}

type Searchable = { title: string; sports: string; content: string } &
  Partial<Record<Exclude<DirectoryFilters["has"], "all">, string | null>>;
export function packageIndex(items: Searchable[]) {
  return items.map(p => [p.title, p.sports, p.content].join(" ").toLowerCase());
}

export function packageMatch(filter: DirectoryFilters) {
  const terms = filter.q.trim().toLowerCase().split(/\s+/);
  return (item: Searchable, index: string) =>
    (filter.has === "all" || !!item[filter.has]) && terms.every(term => index.includes(term));
}
