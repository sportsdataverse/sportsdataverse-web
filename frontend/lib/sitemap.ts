import { readFileSync } from "node:fs";
import { globby } from "globby";
import { SITE } from "./metadata";

// Not listed: any page whose metadata sets `robots: { index: false }`, dynamic [slug]
// routes (posts and snippets come from their MDX files below), member-only
// */manage pages, the per-visitor bookmark list, and /signup, which 404s while
// sign-up is switched off (drop it from this list when sign-up launches).
// The noindex (platform) group sits outside app/(site), so it is never globbed.
const UNLISTED = /\[|(^|\/)manage\/|^blog\/bookmark\/|^signup\//;
const NOINDEX = /robots:\s*\{[^}]*index:\s*false/;

export default async function generate(): Promise<string> {
  const sitePages = (await globby("**/page.tsx", { cwd: "app/(site)" }))
    .filter((page) => !UNLISTED.test(page))
    .filter((page) => !NOINDEX.test(readFileSync(`app/(site)/${page}`, "utf8")))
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
