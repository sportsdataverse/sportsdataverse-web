import {
  examples,
  fields,
  tutorialSample,
  tutorialUrl,
} from "./publicTutorial.ts";
import {
  initialQuery,
  queryString,
  type Query,
  type Row,
} from "./workspaceQuery.ts";

export const tutorialRelease =
  "fd5e653f419033aafe7229bc6dbf5a5592e9b9ab99f62606555bb6436d6d3fff";

export function firstQuery(limit: number): Query {
  if (!Number.isInteger(limit) || limit < 1 || limit > tutorialSample.length)
    throw Error("Choose one to three games.");
  return {
    ...initialQuery("mbb", "schedule"),
    column: "season",
    value: "2025",
    order: "game_id",
    descending: true,
    limit,
  };
}
export function projectCheck(query: Query, rows: Row[]) {
  if (
    query.limit > tutorialSample.length ||
    query.limit < 1 ||
    !Number.isInteger(query.limit)
  )
    return null;
  const expected = firstQuery(query.limit);
  if (queryString(query) !== queryString(expected)) return null;
  const differences = tutorialSample.slice(0, query.limit).flatMap((ref, i) => {
    const sample: Row = ref,
      row = rows[i];
    return fields
      .filter((field) => !row || row[field] !== sample[field])
      .map((field) => ({
        Row: i + 1,
        Field: field,
        Archived: sample[field],
        Current: row?.[field] ?? null,
      }));
  });
  const uri = "https://data.sportsdataverse.org/v1/" + queryString(expected);
  return { differences, python: examples.Python.replace(tutorialUrl(), uri) };
}
