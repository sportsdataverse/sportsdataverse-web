"use client";
import { useRef, useState } from "react";
import { board, draftKey, type Draft } from "@lib/draftBoard";
import type { League } from "@lib/leagueImport";
import { Button } from "@components/ui/button";
import HistoryPlot from "./HistoryPlot";
import ResultTable from "./ResultTable";

export default function DraftBoard({
  league,
  scope,
}: {
  league: League;
  scope: string;
}) {
  const target = useRef<HTMLSelectElement>(null);
  const example = league.sport === "nfl" ? "QB" : "PG";
  const [text, edit] = useState(
    JSON.stringify(
      {
        slots: [{ position: example, count: 2 }],
        players: [1, 2, 3, 4, 5].map((i) => ({
          position: example,
          player: "p" + i,
          projection: 28 - i,
        })),
      },
      null,
      2,
    ),
  );
  const [state, set] = useState<ReturnType<typeof board>>();
  const [team, select] = useState(league.teams[0].id);
  const [message, report] = useState("");
  const [auction, enable] = useState(false);
  const [budget, fund] = useState("200");
  const [minimum, reserve] = useState("1");
  const [price, bid] = useState("1");
  const current = state?.auction;
  const balance = current?.balances.find((b) => b.Team === team);
  const amount = Number(price);
  const warning =
    !current || !balance
      ? ""
      : !balance.Open
        ? "All slots are filled."
        : !Number.isInteger(amount) || amount < current.minimum
          ? "Enter a whole-dollar price of at least $" + current.minimum + "."
          : amount > balance["Maximum bid"]
            ? "Insufficient funds. Keep the minimum for every remaining slot."
            : "";
  const [busy, wait] = useState(false);
  const key = draftKey(scope, league);
  function update(data: unknown) {
    try {
      const next = board(data, league);
      set(next);
      if (next.auction) bid(String(next.auction.minimum));
      report("Unsaved changes.");
    } catch (error) {
      report(
        error instanceof Error && error.message === "Reserve required"
          ? "Insufficient funds to reserve the minimum for all unfilled slots."
          : "Check the budget, minimum bids, unique players and open positions.",
      );
    }
  }
  function change(history: Draft["history"]) {
    if (state) update({ ...state.data, history });
  }
  async function access(save: boolean) {
    wait(true);
    try {
      const draft = save ? state?.data : sessionStorage.getItem(key);
      if (!draft) throw Error();
      const res = await fetch("/api/account/leagues", {
        method: "POST",
        headers: { "content-type": "application/json", "x-workspace": scope },
        body: JSON.stringify({ draft }),
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (save) {
        if (typeof data.token !== "string" || data.token.length > 249900)
          throw Error();
        sessionStorage.setItem(key, data.token);
        report("Draft saved in this tab for up to 24 hours.");
      } else {
        const next = board(data.draft, league);
        set(next);
        enable(!!next.auction);
        if (next.data.auction) {
          fund(String(next.data.auction.budget));
          reserve(String(next.data.auction.minimum));
          bid(String(next.data.auction.minimum));
        }
        edit(
          JSON.stringify(
            { slots: next.data.slots, players: next.data.players },
            null,
            2,
          ),
        );
        report("Saved draft opened.");
      }
    } catch {
      report(
        "Unable to save or open this draft. Check access, storage and league ID.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details className="min-w-0 rounded-md border p-4">
      <summary className="cursor-pointer font-semibold">Draft board</summary>
      <fieldset className="mt-3 min-w-0 space-y-3" disabled={busy}>
        <p>
          Use the example or enter one position per target and required slots
          per team. Record keepers manually. Starting a board replaces unsaved
          picks.
        </p>
        <label className="block">
          Draft pool JSON
          <textarea
            className="block w-full rounded border bg-background p-2 font-mono text-sm"
            rows={5}
            maxLength={100000}
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <label className="block">
          <input
            type="checkbox"
            checked={auction}
            onChange={(e) => enable(e.target.checked)}
          />{" "}
          Start an auction draft
        </label>
        {auction && (
          <div className="flex flex-wrap gap-3">
            <label className="grid">
              Starting budget per manager ($)
              <input
                type="number"
                min={1}
                max={1000000}
                className="w-32 rounded border bg-background p-2"
                value={budget}
                onChange={(e) => fund(e.target.value)}
              />
            </label>
            <label className="grid">
              Minimum bid ($)
              <input
                type="number"
                min={1}
                max={1000000}
                className="w-32 rounded border bg-background p-2"
                value={minimum}
                onChange={(e) => reserve(e.target.value)}
              />
            </label>
            <p>Whole dollars. Settings apply when you start a new board.</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              try {
                const { slots, players } = JSON.parse(text);
                update({
                  league: league.id,
                  sport: league.sport,
                  teams: league.teams.map((t) => t.id),
                  slots,
                  players,
                  history: [],
                  ...(auction
                    ? {
                        auction: {
                          budget: Number(budget),
                          minimum: Number(minimum),
                        },
                      }
                    : {}),
                });
              } catch {
                report("Check the draft JSON.");
              }
            }}
          >
            Start board
          </Button>
          <Button variant="outline" onClick={() => access(false)}>
            Open saved draft
          </Button>
          <Button disabled={!state} onClick={() => access(true)}>
            Save draft
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              sessionStorage.removeItem(key);
              set(undefined);
              report("Draft cleared.");
            }}
          >
            Clear draft
          </Button>
        </div>
        <p role="status">{message}</p>
        {state && (
          <>
            {current && (
              <>
                <h4 className="font-semibold">
                  Auction values · minimum ${current.minimum}
                </h4>
                <p>
                  Each manager reserves the minimum for every unfilled slot.
                  Remaining dollars go to projected starters in proportion to
                  points above the next player at their position. If all gains
                  are zero, starters split the remaining dollars evenly, rounded
                  to whole dollars.
                </p>
                <ResultTable rows={current.balances} />
                <p className="text-sm">
                  Completed managers keep unspent dollars. All purchases and
                  keepers cost at least the minimum.
                </p>
                {state.scarcity.some((s) => s.Open > 0 && s.Surplus <= 0) && (
                  <p>
                    No reserve player at some positions. The lowest available
                    score sets the baseline. Missing slots keep their minimum
                    bid.
                  </p>
                )}
                {!!current.values.length && (
                  <>
                    <HistoryPlot
                      plot={{
                        x: "Points above replacement",
                        y: "Value ($)",
                        label: "Projected auction values",
                        points: current.values.map((r) => ({
                          x: r.Gain,
                          y: r.Value,
                          name: r.Player,
                        })),
                      }}
                    />
                    <p>
                      Values are estimates. Your legal bid depends on your
                      remaining cash and slots.
                    </p>
                    <ResultTable rows={current.values} />
                  </>
                )}
              </>
            )}
            <h4>Position scarcity</h4>
            <p>
              Surplus is available players minus open slots. Last starter is the
              projected score at the final open slot.
            </p>
            <ResultTable rows={state.scarcity} />
            <label className="block">
              Drafting team{" "}
              <select
                className="max-w-full border bg-background p-2"
                value={team}
                onChange={(e) => select(e.target.value)}
              >
                {league.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.id}
                  </option>
                ))}
              </select>
            </label>
            <ResultTable rows={state.needs.filter((r) => r.team === team)} />
            <h4>
              Ranked targets · top {Math.min(30, state.available.length)} of{" "}
              {state.available.length}
            </h4>
            {!!state.available.length && (
              <>
                <ResultTable rows={state.available.slice(0, 30)} />
                {current && balance && (
                  <div className="space-y-2">
                    <p className="break-all font-medium">
                      {team} · ${balance.Remaining} remaining · {balance.Open}{" "}
                      open · Maximum bid ${balance["Maximum bid"]}
                    </p>
                    <label className="block">
                      Keeper or pick price ($){" "}
                      <input
                        className="w-28 rounded border bg-background p-2"
                        type="number"
                        step={1}
                        min={current.minimum}
                        max={balance["Maximum bid"]}
                        value={price}
                        onChange={(e) => bid(e.target.value)}
                      />
                    </label>
                    {warning && <p role="alert">{warning}</p>}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    ref={target}
                    key={state.data.history.length}
                    aria-label="Draft target"
                    className="max-w-full border bg-background p-2"
                  >
                    {state.available.map((p) => (
                      <option key={p.player} value={p.player}>
                        {p.player} · {p.position} · {p.projection}
                      </option>
                    ))}
                  </select>
                  {(["Keeper", "Pick"] as const).map((kind) => (
                    <Button
                      key={kind}
                      disabled={!!warning}
                      onClick={() => {
                        const player = target.current!.value;
                        change([
                          ...state.data.history,
                          {
                            team,
                            player,
                            kind,
                            ...(current ? { price: amount } : {}),
                          },
                        ]);
                      }}
                    >
                      {kind}
                    </Button>
                  ))}
                </div>
              </>
            )}
            <h4>Pick history</h4>
            <Button
              disabled={!state.data.history.length}
              variant="outline"
              onClick={() => change(state.data.history.slice(0, -1))}
            >
              Undo last entry
            </Button>
            {state.data.history.map((h, i) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 break-all"
                key={h.player}
              >
                <span>
                  {i + 1}. {h.kind} · {h.player} · {h.team}
                  {h.price !== undefined && " · $" + h.price}
                </span>
                <Button
                  variant="outline"
                  onClick={() =>
                    change(state.data.history.filter((_, j) => j !== i))
                  }
                >
                  Remove {h.player}
                </Button>
              </div>
            ))}
          </>
        )}
      </fieldset>
    </details>
  );
}
