import type { ProjectType } from "./types.ts";

const examples: ProjectType[] = [
  { name: "NBA team benchmarks", tools: ["TypeScript", "NBA"], description: "Compare teams across measures from the public NBA archive.",
    githubURL: "https://github.com/sportsdataverse/sportsdataverse-web/blob/main/frontend/app/(site)/data/benchmarks/page.tsx",
    previewURL: "https://www.sportsdataverse.org/data/benchmarks" },
  { name: "NBA standings by date", tools: ["TypeScript", "NBA"], description: "Choose a date and compare team records from completed games.",
    githubURL: "https://github.com/sportsdataverse/sportsdataverse-web/blob/main/frontend/app/(site)/data/standings/page.tsx",
    previewURL: "https://www.sportsdataverse.org/data/standings" },
];

export function projectUrl(raw: unknown) {
  if (typeof raw !== "string" || !/^https?:\/\//i.test(raw.trim())) return;
  try {
    const url = new URL(raw);
    if (!url.username && !url.password) return url.href;
  } catch { return; }
}

function projectCover(raw?: string) {
  if (typeof raw === "string" && raw.startsWith("/images/") && !/[?#\\]/.test(raw)) {
    const local = new URL(raw, "https://example.org");
    if (local.pathname.startsWith("/images/")) return local.pathname;
  }
  const address = projectUrl(raw);
  return address?.startsWith("https://") ? address : undefined;
}

// Public cards and filters use identical normalized resources. Preserve
// authored labels while grouping repeated spellings in the tools filter.
export function projectCards(rows: ProjectType[] | null) {
  return (rows ?? examples).flatMap(p => {
    if (p.pinned === false || typeof p.name !== "string" || !p.name.trim()) return [];
    const labels = new Map<string, string>();
    if (Array.isArray(p.tools)) for (const raw of p.tools) {
      const label = typeof raw === "string" ? raw.trim() : "";
      if (label && !labels.has(label.toLowerCase())) labels.set(label.toLowerCase(), label);
    }
    return [{
      id: p._id ?? p.id, name: p.name.trim(),
      description: typeof p.description === "string" ? p.description.trim() : "",
      githubURL: projectUrl(p.githubURL) ?? "", previewURL: projectUrl(p.previewURL),
      coverImage: projectCover(p.coverImage), tools: [...labels.values()],
    }];
  });
}
