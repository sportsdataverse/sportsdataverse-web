import { globby } from "globby";
import { SITE } from "./metadata";

export default async function generate(): Promise<string> {
  const pages = await globby([
    "pages/*.tsx",
    "posts/*.mdx",
    "snippets/*.mdx",
    "!pages/_*.tsx",
    "!pages/api",
    "!pages/404.tsx",
  ]);


  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        ${pages
          .map((page) => {
            const path = page
              .replace("pages", "")
              .replace("posts", "/blog")
              .replace("snippets", "/snippets")
              .replace(".tsx", "")
              .replace(".mdx", "");
            const route = path === "/index" ? "" : path;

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
