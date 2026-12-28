"use client";
import { useState } from "react";
import { Button } from "@components/ui/button";
import { diagnose, reviewRequest, roll, seasonOf } from "@lib/seasonReview";
import { queryString, type Query, type Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";

const field =
  "block w-full min-h-11 rounded-md border bg-background p-2 text-base";

function RosterReview({ query, target }: { query: Query; target?: number }) {
  const [match, setMatch] = useState(
    query.column === "team_id" ? "team_id" : "athlete_id",
  );
  const [busy, wait] = useState(false);
  const [result, show] = useState<{ rows: Row[]; note: string }>();
  const [warning, setWarning] = useState("");
  const first = seasonOf(query) ?? new Date().getUTCFullYear() - 1;
  const college = ["mbb", "wbb"].includes(query.league);
  if (!college && !["nba", "wnba"].includes(query.league)) return null;
  function clear() {
    show(undefined);
    setWarning("");
  }
  return (
    <details className="py-2 space-y-3">
      <summary className="py-3 font-semibold cursor-pointer">
        Check basketball roster changes
      </summary>
      <p>
        Compare a team or athlete by ESPN ID. A team check shows who is missing,
        while a player check can find a new team. Review up to 249 records per
        season. This does not add filters.
      </p>
      <form
        onChange={clear}
        onSubmit={async (e) => {
          e.preventDefault();
          clear();
          const data = new FormData(e.currentTarget);
          const parsed = reviewRequest.safeParse({
            league: query.league,
            match,
            id: data.get("id"),
            from: Number(data.get("from")),
            to: Number(data.get("to")),
            conference: data.has("conference"),
          });
          if (!parsed.success)
            return setWarning(
              "Enter a positive numeric ID and a later end year.",
            );
          wait(true);
          try {
            const res = await fetch("/api/account/season-review", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(parsed.data),
            });
            const panel = await res.json();
            if (!res.ok) return setWarning(panel.message);
            show(panel);
          } catch {
            setWarning(
              "Unable to verify these rosters. The original filters are unchanged.",
            );
          } finally {
            wait(false);
          }
        }}
      >
        <fieldset disabled={busy} className="min-w-0 grid gap-3 sm:grid-cols-2">
          <label>
            Compare by
            <select
              name="match"
              value={match}
              onChange={(e) => setMatch(e.target.value)}
              className={field}
            >
              <option value="athlete_id">Athlete</option>
              <option value="team_id">Team</option>
            </select>
          </label>
          <label>
            ESPN ID
            <input
              key={match}
              required
              className={field}
              name="id"
              inputMode="numeric"
              maxLength={14}
              defaultValue={query.column === match ? query.value : ""}
            />
          </label>
          <label>
            Prior season
            <input
              name="from"
              required
              type="number"
              className={field}
              min={1850}
              max={2099}
              readOnly={!!target}
              defaultValue={first}
            />
          </label>
          <label>
            Later season
            <input
              name="to"
              required
              type="number"
              className={field}
              min={1851}
              max={2100}
              readOnly={!!target}
              defaultValue={target ?? first + 1}
            />
          </label>
          {college && match === "team_id" && (
            <label className="flex items-center min-h-11 gap-2">
              <input name="conference" type="checkbox" />
              Include verified conference IDs (+2 calls)
            </label>
          )}
          <Button className="min-h-11" type="submit">
            {busy ? "Checking…" : "Compare rosters · 3 calls"}
          </Button>
        </fieldset>
      </form>
      {warning && <p role="alert">{warning}</p>}
      {result && (
        <>
          <p role="status">{result.note}</p>
          {result.rows.length ? (
            <ResultTable rows={result.rows} />
          ) : (
            <p>
              No matching roster entries in either season. Check the ID and
              years.
            </p>
          )}
        </>
      )}
    </details>
  );
}

async function previewRows(query: Query) {
  const response = await fetch("/api/account/workspace", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "query", ...query }),
  });
  if (!response.ok) throw Error("Check workspace access and season coverage.");
  return (await response.json()).data as Row[];
}
function Alternative({ query }: { query: Query }) {
  const [message, set] = useState("");
  const [busy, wait] = useState(false);
  async function check() {
    wait(true);
    set("");
    try {
      const rows = await previewRows(query);
      set(
        rows.length
          ? "The alternate query returned " +
              rows.length +
              " rows. Review the original filter and season."
          : "The alternate query was also empty. Verify the dataset and season before drawing a conclusion.",
      );
    } catch {
      set(
        "Unable to verify the alternative. Check workspace access and coverage.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-2">
      <p>Check three rows without changing your filters.</p>
      <code className="block break-all">GET /v1/{queryString(query)}</code>
      <Button
        variant="outline"
        disabled={busy}
        className="min-h-11"
        onClick={check}
      >
        {busy ? "Checking…" : "Test alternative · 1 call"}
      </Button>
      <p role="status">{message}</p>
    </div>
  );
}
export function EmptyReview({ query }: { query: Query }) {
  const { years, reason, alternative } = diagnose(query);
  return (
    <section className="space-y-2 rounded-lg border p-4">
      <h4 className="font-semibold">Why the result may be empty</h4>
      <p>{reason}</p>
      {!!years.length && (
        <p>Verified public archive seasons · {years.join(", ")}</p>
      )}
      {alternative && <Alternative query={alternative} />}
      <RosterReview query={query} />
    </section>
  );
}
export function SeasonCopy({
  query,
  open,
}: {
  query: Query;
  open: (q: Query) => void;
}) {
  const prior = seasonOf(query);
  const [target, choose] = useState((prior ?? 0) + 1);
  const [checked, approve] = useState<Query>();
  const [busy, wait] = useState(false);
  const [message, report] = useState("");
  if (!prior || prior >= 2100) return null;
  const valid = Number.isInteger(target) && target > prior && target <= 2100;
  async function preview() {
    wait(true);
    approve(undefined);
    report("");
    try {
      const draft = roll(query, target);
      const [row] = await previewRows({ ...draft, limit: 1 });
      if (!row || String(row.season) !== String(target))
        return report(
          "No verified row for this season. Check coverage before copying.",
        );
      if (draft.order && !Object.hasOwn(row, draft.order))
        return report("The sort field is missing from the target season.");
      approve(draft);
      report(
        "The target season and sort field were found. Review roster changes separately. Opening this draft does not save it.",
      );
    } catch {
      report(
        "Check dataset access, season coverage and the sort field. No copy was made.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details className="space-y-3 pt-2">
      <summary className="py-3 font-semibold cursor-pointer">
        Copy season filters from {prior}
      </summary>
      <p>
        Keep the original query intact. Check the target, open the draft, then
        save it under a new project name. Only the season changes.
      </p>
      <label className="block max-w-xs">
        Target season
        <input
          className={field}
          type="number"
          min={prior + 1}
          max={2100}
          disabled={busy}
          value={target || ""}
          onChange={(e) => {
            choose(+e.target.value);
            approve(undefined);
            report("");
          }}
        />
      </label>
      {valid && <RosterReview key={target} query={query} target={target} />}
      <Button
        variant="outline"
        className="min-h-11"
        disabled={!valid || busy}
        onClick={preview}
      >
        {busy ? "Checking…" : "Check season · 1 call"}
      </Button>
      <p role="status">{message}</p>
      {checked && (
        <>
          <code className="block break-all">{queryString(checked)}</code>
          <Button className="min-h-11" onClick={() => open(checked)}>
            Open seasonal copy
          </Button>
        </>
      )}
    </details>
  );
}
