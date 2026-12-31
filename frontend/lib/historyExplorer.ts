import { z } from "zod";
import { sampleCursor, samplePage } from "./queryLimits.ts";

// sdv-db docs/sdv-data-api.graphql at a840507, projected to the two historical
// roots already vetted for the workbench. These examples never use its executor.
export const historySnapshot = "a840507";
export const historyRoots = ["playerSeasons", "teamSeasons"] as const;
type Root = typeof historyRoots[number];
const variables = z.strictObject({
  season: z.number().int().min(1920).max(2025),
  first: z.number().int().min(1).max(100),
  count: z.boolean(),
});

export const sampleVariables = JSON.stringify({ season: 2025, first: 1, count: false }, null, 2);

export function previewHistory(root: string, text: string) {
  const approved = historyRoots.find(name => name === root);
  if (!approved) return { issue: root === "liveGame"
    ? "Live fields require separate live access and are excluded here."
    : "Choose a historical root from this snapshot." } as const;
  if (text.length > 512) return { issue: "Keep the variables within 512 characters." } as const;
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch {
    return { issue: "Enter a JSON object with season, first and count." } as const;
  }
  const result = variables.safeParse(parsed);
  if (!result.success) {
    const field = result.error.issues[0].path[0];
    const issue = field === "season" ? "Select one NFL season from 1920 through 2025 as an integer."
      : field === "first" ? "Enter an integer from 1 to 100 for first."
      : field === "count" ? "Set count to true or false without quotes."
      : "Use only season, first and count. No keys or headers.";
    return { issue } as const;
  }
  return historicalExample(approved, result.data);
}

function historicalExample(root: Root, values: z.infer<typeof variables>) {
  const player = root === "playerSeasons";
  const type = player ? "PlayerSeason" : "TeamSeason";
  const name = player ? "playerName" : "teamName";
  const fields = ["season", name, "games"];
  const query = `query SeasonPage($season: Int!, $first: Int!, $count: Boolean!) {
  ${root}(league: NFL, filter: {season: {eq: $season}}, first: $first) {
    nodes { ...SeasonFields }
    pageInfo { hasNextPage endCursor }
    totalCount @include(if: $count)
  }
}

fragment SeasonFields on ${type} {
  ${fields.join(" ")}
}`;
  const { first, count } = values;
  const read = { root, ...values };
  const page = samplePage(read, null);
  const records = [page.node, samplePage(read, sampleCursor).node];
  const hasNextPage = first < records.length;
  const connection = {
    nodes: records.slice(0, first),
    pageInfo: { hasNextPage, endCursor: hasNextPage ? sampleCursor : null },
    ...(count ? { totalCount: records.length } : {}),
  };
  return {
    root, fields, values, query,
    request: JSON.stringify({ query, variables: values }, null, 2),
    response: { data: { [root]: connection }, errors: page.errors },
  };
}
