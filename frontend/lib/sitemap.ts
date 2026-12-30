import { readFileSync } from "node:fs";
import { globby } from "globby";
import { audience, type FlagName } from "./flags.ts";
import { SITE } from "./metadata.ts";

// Not listed: any page whose metadata sets `robots: { index: false }`, dynamic [slug]
// routes (posts and snippets come from their MDX files below), member-only
// */manage pages, the per-visitor bookmark list, and /signup, which 404s while
// sign-up is switched off (drop it from this list when sign-up launches).
// The noindex (platform) group sits outside app/(site), so it is never globbed.
const UNLISTED = /\[|(^|\/)manage\/|^blog\/bookmark\/|^signup\//;
const NOINDEX = /robots:\s*\{[^}]*index:\s*false/;
// Listed exactly while their flag is on for everyone, which is when the page drops its noindex.
const FLAGGED: Record<string, FlagName> = {
  "api-docs/page.tsx": "api_docs",
  "api-docs/graphql/page.tsx": "graphql_docs",
  "pricing/page.tsx": "pricing",
  "pricing/compare/page.tsx": "pricing",
};

const listed = (page: string) =>
  Object.hasOwn(FLAGGED, page)
    ? audience(FLAGGED[page]).everyone
    : !NOINDEX.test(readFileSync(`app/(site)/${page}`, "utf8"));

export default async function generate(): Promise<string> {
  const sitePages = (await globby("**/page.tsx", { cwd: "app/(site)" }))
    .filter((page) => !UNLISTED.test(page))
    .filter(listed)
    .map((page) => (page === "page.tsx" ? "" : `/${page.replace(/\/page\.tsx$/, "")}`))
    .sort();
  const mdx = (await globby(["posts/*.mdx", "snippets/*.mdx"])).sort();
  const routes = [
    ...sitePages,
    ...mdx.map((page) => page.replace("posts", "/blog").replace("snippets", "/snippets").replace(".mdx", "")),
  ];

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        ${routes
          .map((route) => {
            return `
              <url>
                  <loc>${`${SITE}${route}`}</loc>
              </url>
            `;
          })
          .join("")}
    </urlset>
    `;

  return sitemap;
}
