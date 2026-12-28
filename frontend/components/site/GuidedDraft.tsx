"use client";
import { useState } from "react";
import { Button } from "@components/ui/button";
import { board } from "@lib/draftBoard";
import {
  defaults,
  explain,
  prepareRoom,
  record,
  scenario,
  type Room,
} from "@lib/guidedDraft";
import ResultTable from "./ResultTable";

const field =
  "block min-h-11 w-full min-w-0 rounded-md border bg-background p-2";
function Session({
  room,
  developer,
  save,
}: {
  room: Room;
  developer: boolean;
  save: (room: Room) => void;
}) {
  const { data, missing } = room;
  const { auction, available } = board(data, room.roster);
  const [warning, set] = useState("");
  const [results, show] = useState<ReturnType<typeof scenario>>();
  function change(pick?: Room["data"]["history"][number]) {
    try {
      save(record(room, pick));
      show(undefined);
      set("");
    } catch {
      set(
        "Choose a player with an open position and reserve at least one dollar per remaining slot.",
      );
    }
  }
  return (
    <section className="space-y-3">
      <h3 className="font-semibold">
        {data.league} · {data.sport.toUpperCase()}
      </h3>
      <p>
        Weights{" "}
        {room.roster.scoring.map((r) => r.stat + " × " + r.points).join(", ")}.
        Reserve $1 per open slot. Picks and keepers both use the same budget.
      </p>
      {missing.length > 0 && (
        <details>
          <summary className="py-3 cursor-pointer">
            {missing.length} missing projections excluded
          </summary>
          <ResultTable rows={missing} />
        </details>
      )}
      <ResultTable rows={auction!.balances} />
      {!!available.length && (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            change({
              team: String(values.get("team")),
              player: String(values.get("player")),
              kind: values.get("kind") === "Keeper" ? "Keeper" : "Pick",
              price: Number(values.get("price")),
            });
          }}
        >
          <label>
            Draft team
            <select name="team" className={field}>
              {data.teams.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Available player
            <select name="player" className={field}>
              {available.map((p) => (
                <option key={p.player} value={p.player}>
                  {p.player} · {p.position} · {p.projection} points
                </option>
              ))}
            </select>
          </label>
          <label>
            Assignment
            <select name="kind" className={field}>
              <option>Keeper</option>
              <option>Pick</option>
            </select>
          </label>
          <label>
            Winning bid ($)
            <input
              className={field}
              type="number"
              required
              min="1"
              defaultValue={1}
              name="price"
            />
          </label>
          <Button type="submit" className="min-h-11">
            Record bid
          </Button>
        </form>
      )}
      {data.history.length > 0 && (
        <>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => change()}
          >
            Undo last bid
          </Button>
          <ResultTable rows={data.history} />
        </>
      )}
      {developer && (
        <form
          className="space-y-3"
          onChange={() => show(undefined)}
          onSubmit={(e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            try {
              show(
                scenario(room, Number(values.get("seed")), [
                  String(values.get("first")),
                  String(values.get("second")),
                ]),
              );
              set("");
            } catch {
              show(undefined);
              set(
                "Choose two different teams with at least one pick each and up to twelve slots per team.",
              );
            }
          }}
        >
          <p>
            Compare one week over 128 seeded runs. Standard deviation is 15% of
            each absolute projection, capped at 1,000 points. Empty slots score
            zero.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {["first", "second"].map((name, i) => (
              <label key={name}>
                Scenario team {i + 1}
                <select
                  name={name}
                  className={field}
                  defaultValue={data.teams[i]}
                >
                  {data.teams.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Draft seed
              <input
                className={field}
                name="seed"
                type="number"
                min={0}
                max={4294967295}
                required
                defaultValue={42}
              />
            </label>
          </div>
          <Button type="submit" className="min-h-11">
            Simulate draft
          </Button>
          {results && (
            <>
              <p role="status">Projected results · seed {results.seed}</p>
              <ResultTable rows={results.summary} />
            </>
          )}
        </form>
      )}
      {warning && <p role="alert">{warning}</p>}
    </section>
  );
}

const inputs = {
  name: "League ID",
  teams: "Team IDs",
  budget: "Budget per team ($)",
  slots: "Slots per team",
  scoring: "Points per stat",
} as const;
export default function GuidedDraft({ developer }: { developer: boolean }) {
  const [rooms, update] = useState<Room[]>([]);
  const [active, select] = useState(0);
  const [message, report] = useState("");
  const chosen = rooms[active];
  return (
    <details className="space-y-4 rounded-md border p-3">
      <summary className="py-3 font-semibold cursor-pointer">
        Guided CSV draft room
      </summary>
      <p>
        Paste a roster with one row per candidate, including keepers and free
        agents. Map scoring columns by header name and enter weekly stats. Use
        simple IDs without spaces or commas. This local room is independent of
        saved leagues. Leaving the page clears all drafts.
      </p>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          try {
            const room = prepareRoom(
              Object.fromEntries(new FormData(form)) as typeof defaults,
            );
            if (rooms.some((r) => r.data.league === room.data.league))
              throw Error(
                "Use a different league ID or disconnect the existing draft first.",
              );
            if (rooms.length >= (developer ? 8 : 1))
              throw Error(
                developer
                  ? "Disconnect a draft before adding another."
                  : "Disconnect this draft first. Multiple rooms require Developer.",
              );
            update([...rooms, room]);
            select(rooms.length);
            form.reset();
            report("");
          } catch (err) {
            report(explain(err));
          }
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Sport
            <select name="sport" className={field}>
              <option value="nba">NBA</option>
              <option value="nfl">NFL</option>
            </select>
          </label>
          {Object.entries(inputs).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                required
                name={key}
                maxLength={500}
                className={field}
                defaultValue={defaults[key as keyof typeof defaults]}
              />
            </label>
          ))}
        </div>
        <label className="block">
          Roster CSV
          <textarea
            className={field + " font-mono"}
            rows={6}
            maxLength={100000}
            name="csv"
            required
            defaultValue={defaults.csv}
            spellCheck={false}
          />
        </label>
        <label className="flex min-h-11 gap-2 items-center">
          <input required type="checkbox" />I am authorized to use this CSV for
          this draft.
        </label>
        <Button type="submit" className="min-h-11">
          Start CSV draft
        </Button>
        {message && <p role="alert">{message}</p>}
      </form>
      {chosen && (
        <>
          <label className="block">
            Active draft
            <select
              className={field}
              value={active}
              onChange={(e) => select(+e.target.value)}
            >
              {rooms.map((r, i) => (
                <option key={r.data.league} value={i}>
                  {r.data.league}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => {
              update(rooms.filter((_, i) => i !== active));
              select(0);
              report("");
            }}
          >
            Disconnect {chosen.data.league}
          </Button>
          <Session
            key={chosen.data.league}
            room={chosen}
            developer={developer}
            save={(room) =>
              update(rooms.map((r, i) => (i === active ? room : r)))
            }
          />
        </>
      )}
    </details>
  );
}
