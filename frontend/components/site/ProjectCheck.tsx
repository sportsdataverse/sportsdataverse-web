import { projectCheck, tutorialRelease } from "@lib/firstProject";
import type { Query, Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";

export default function ProjectCheck({
  query,
  rows,
}: {
  query: Query;
  rows: Row[];
}) {
  const check = projectCheck(query, rows);
  if (!check) return null;
  return (
    <section className="space-y-3 rounded-md border p-4">
      <h4 className="font-semibold">Compare with the tutorial archive</h4>
      {check.differences.length ? (
        <>
          <p>
            The five tutorial fields differ from the archive. Corrections or a
            change in game ordering can affect this page. Compare by row before
            using these scores.
          </p>
          <ResultTable rows={check.differences} />
        </>
      ) : (
        <p>The five tutorial fields match for every selected game.</p>
      )}
      <p className="break-all text-sm">
        2025 schedule archive · SHA256 {tutorialRelease}
      </p>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">
          Reproduce this request in Python
        </summary>
        <p>
          Use a private SDV_API_KEY with equivalent access. Running the client
          uses one call and reads the current revision.
        </p>
        <pre className="overflow-auto text-sm">{check.python}</pre>
      </details>
    </section>
  );
}
