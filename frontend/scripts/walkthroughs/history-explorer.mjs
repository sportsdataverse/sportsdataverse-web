import assert from "node:assert/strict";

// Isolated preview with a synthetic entitlement. Never enter a key or run the workspace editor.
export default async function historyExplorer(page, base) {
  if (base) await page.goto(base + "/workspace/graphql", { waitUntil: "networkidle" });
  const scope = page.getByRole("region", { name: "Explore historical GraphQL" });
  await scope.getByRole("button", { name: "Check liveGame permission" }).press("Enter");
  await scope.getByText(/Live fields require separate live access/).waitFor();
  await scope.getByLabel("Historical root").selectOption("teamSeasons");
  await scope.getByText("Copy a query with variables", { exact: true }).press("Enter");
  const field = scope.getByLabel("Historical request body");
  const request = JSON.parse(await field.inputValue());
  assert.match(request.query, /fragment SeasonFields on TeamSeason/);
  assert.deepEqual(request.variables, { season: 2025, first: 1, count: false });
  await scope.getByText("Inspect the sample response", { exact: true }).press("Enter");
  await scope.getByText(/The totalCount field is absent/).waitFor();
  await scope.getByText("Compare partial data and resume a sample page", { exact: true }).press("Enter");
  await scope.getByRole("button", { name: "Resume with sample cursor" }).press("Enter");
  await scope.getByText("End of sample", { exact: true }).waitFor();
  await scope.getByRole("button", { name: "Return to first page" }).press("Enter");
  await scope.getByText("Next cursor · sample-page-2").waitFor();
  const variables = scope.getByLabel("Preview variables · JSON");
  await variables.fill('{"first":1,"count":false}');
  await scope.getByRole("alert").waitFor();
  assert.equal(await field.count(), 0);
  assert.equal(await scope.getByRole("link", { name: "Save expected access by plan" }).count(), 0);
  await variables.fill('{"season":2024,"first":2,"count":true}');
  await scope.getByText("Inspect the sample response", { exact: true }).press("Enter");
  await scope.getByText(/The response includes totalCount/).waitFor();
  await scope.getByRole("button", { name: "Reset preview variables" }).click();
}
