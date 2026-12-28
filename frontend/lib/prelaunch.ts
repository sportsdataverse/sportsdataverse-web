import { catalog, datasets, verifiedCatalog } from "./planCatalog.ts";
import { TIERS } from "./tiers.ts";

// Anonymous, read-only observations of the closed storefront. Never accept credentials.
const site = "https://www.sportsdataverse.org";
const api = "https://data.sportsdataverse.org";

function planChecks(raw: unknown, cache: string | null) {
  if (
    !Array.isArray(raw) ||
    raw.length !== Object.keys(TIERS).length ||
    !verifiedCatalog(catalog(raw))
  ) {
    return ["Unexpected public plan list, pricing or features"];
  }
  const issues = new Set<string>();
  for (const row of raw) {
    const live = row.tier === "team" || row.tier === "commercial";
    if (
      ["live", "live_feed", "graphql"].some(
        (f) => row.features.includes(f) !== live,
      ) ||
      row.max_streams !== (live ? (row.tier === "team" ? 4 : 16) : 0)
    ) {
      issues.add("Unexpected live or GraphQL entitlement");
    }
    if (!Array.isArray(row.available_datasets)) {
      issues.add("Dataset availability is missing from the deployed API");
    } else if (
      row.available_datasets.some(
        (f: unknown) =>
          !datasets.some((d) => d === f) ||
          !row.features.includes(f) ||
          ["free", "academic"].includes(row.tier),
      )
    ) {
      issues.add("Dataset availability exceeds plan permissions");
    }
  }
  if (
    !cache
      ?.split(",")
      .some((directive) => directive.trim().toLowerCase() === "no-store")
  ) {
    issues.add("Availability response lacks no-store");
  }
  return Array.from(issues);
}

export async function prelaunch(request: typeof fetch = fetch) {
  const probes: [string, string, number][] = [
    ["Tutorial", site + "/data/tutorial", 200],
    ["Pricing", site + "/pricing", 404],
    ["Workspace", site + "/workspace", 404],
    ["Registration", api + "/v1/auth/status", 200],
    ["Catalog", api + "/v1/plans?availability=true", 200],
  ];
  return Promise.all(
    probes.map(async ([name, url, status]) => {
      try {
        const res = await request(url, {
          redirect: "error",
          credentials: "omit",
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        });
        if (res.status !== status) {
          await res.body?.cancel();
          return {
            name,
            issues: [`Expected HTTP ${status}, received ${res.status}`],
          };
        }
        if (name === "Catalog") {
          return {
            name,
            issues: planChecks(
              await res.json(),
              res.headers.get("cache-control"),
            ),
          };
        }
        if (name === "Registration") {
          const data = await res.json();
          if (data?.signup_enabled !== false || data?.preview !== false) {
            return {
              name,
              issues: ["Public signup or preview is open or unknown"],
            };
          }
        } else {
          await res.body?.cancel();
        }
        return { name, issues: [] };
      } catch {
        return {
          name,
          issues: [
            "Request failed, redirected or returned an invalid response",
          ],
        };
      }
    }),
  );
}
