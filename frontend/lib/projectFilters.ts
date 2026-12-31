import type { projectCards } from "./projectCards.ts";

type Entry = ReturnType<typeof projectCards>[number];

export function projectOptions(params: Pick<URLSearchParams, "getAll">) {
  function single(key: string, limit: number) {
    const values = params.getAll(key);
    return values.length === 1 ? values[0].replace(/[\r\n]/g, " ").slice(0, limit) : "";
  }
  return {
    q: single("q", 120),
    tool: single("tool", 80).trim().toLowerCase(),
    preview: single("preview", 4) === "yes",
    alpha: single("sort", 8) === "name",
  };
}

type Options = ReturnType<typeof projectOptions>;
export function projectLink({ q, tool, preview, alpha }: Options) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (tool) params.set("tool", tool);
  if (preview) params.set("preview", "yes");
  if (alpha) params.set("sort", "name");
  return "/projects" + (params.size ? "?" + params : "");
}

export function projectIndex(rows: Entry[]) {
  const labels = new Map<string, string>();
  const entries = rows.map((row, i) => {
    const tools = row.tools.map(label => {
      const key = label.replace(/[\r\n]/g, " ").toLowerCase();
      if (key.length <= 80 && !labels.has(key)) labels.set(key, label);
      return key;
    });
    const text = [row.name, row.description, ...tools].join(" ").toLowerCase();
    return { row, tools, text, i };
  });
  const options = [...labels].sort(([a], [b]) => a.localeCompare(b, "en"));
  return { entries, options };
}

export function selectProjects(index: ReturnType<typeof projectIndex>, filters: Options) {
  const words = filters.q.trim().toLowerCase().split(/\s+/);
  const matches = index.entries.filter(({ row, tools, text }) =>
    (!filters.tool || tools.includes(filters.tool)) &&
    (!filters.preview || row.previewURL) &&
    words.every(word => text.includes(word)));
  if (filters.alpha) matches.sort((a, b) => a.row.name.localeCompare(b.row.name, "en", { sensitivity: "base" }) || a.i - b.i);
  return matches;
}
