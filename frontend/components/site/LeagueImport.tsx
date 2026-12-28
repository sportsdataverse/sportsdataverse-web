"use client";
import GuidedDraft from "./GuidedDraft";
import LeagueStudies from "./LeagueStudies";
import ScheduleLuck from "./ScheduleLuck";
import Dynasty from "./Dynasty";
import BestBall from "./BestBall";
import Waivers from "./Waivers";
import Trades from "./Trades";
import Playoffs from "./Playoffs";
import { useState } from "react";
import { league, review, sample, type League } from "@lib/leagueImport";
import CustomScoring from "./CustomScoring";
import LeagueHub from "./LeagueHub";
import DraftBoard from "./DraftBoard";
import ResultTable from "./ResultTable";
import { Button } from "@components/ui/button";

export default function LeagueImport({
  scope,
  mapping,
  developer = false,
}: {
  scope: string;
  mapping: Parameters<typeof review>[1];
  developer?: boolean;
}) {
  const [preview, show] = useState<League | null>(null);
  const [message, report] = useState("");
  const [busy, wait] = useState(false);
  const [confirmed, consent] = useState(false);
  const storage = "league-import-" + scope;
  async function access(action: "open" | "save") {
    wait(true);
    report("");
    try {
      const input =
        action === "open" ? sessionStorage.getItem(storage) : preview;
      if (!input) throw Error();
      const res = await fetch("/api/account/leagues", {
        method: "POST",
        headers: { "content-type": "application/json", "x-workspace": scope },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (action === "save") {
        if (typeof data.token !== "string") throw Error();
        sessionStorage.setItem(storage, data.token);
        report("League saved in this tab.");
      } else {
        show(league.parse(data.league));
        consent(false);
      }
    } catch {
      report(
        "Check access or choose a valid export. The saved league has not changed.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details className="space-y-3 rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">
        Fantasy league import
      </summary>
      <GuidedDraft developer={developer} />
      <p>
        Import an authorized NFL or NBA JSON export up to 100 KB. Use a unique
        slot per team. Saving the primary league replaces this tab’s primary
        snapshot for up to 24 hours. Unresolved players stay unassigned.
      </p>
      <details>
        <summary>Example format</summary>
        <pre className="max-w-full overflow-auto text-sm">
          {JSON.stringify(sample, null, 2)}
        </pre>
      </details>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <input
          className="max-w-full"
          aria-label="League JSON"
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            wait(true);
            consent(false);
            report("");
            show(null);
            try {
              if (file.size > 100000) throw Error();
              show(league.parse(JSON.parse(await file.text())));
            } catch {
              report(
                "Invalid export. Check team references, scoring and unique slots.",
              );
            } finally {
              wait(false);
            }
          }}
        />
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => access("open")} variant="outline">
            Open saved league
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              sessionStorage.removeItem(storage);
              show(null);
              consent(false);
              report("Cleared.");
            }}
          >
            Clear league
          </Button>
        </div>
        {developer && (
          <LeagueHub
            scope={scope}
            current={confirmed ? preview : null}
            onSwitch={(l) => {
              show(l);
              consent(false);
              report(
                l
                  ? "Confirm permission again to use the selected roster."
                  : "Disconnected.",
              );
            }}
          />
        )}
        {preview && (
          <>
            <h3>
              Preview · {preview.sport.toUpperCase()} · {preview.id}
            </h3>
            <h4>Teams</h4>
            <ResultTable rows={preview.teams} />
            <h4>Scoring</h4>
            <ResultTable rows={preview.scoring} />
            <h4>Roster and ID matches</h4>
            <ResultTable rows={review(preview, mapping)} />
            <label className="block">
              <input
                checked={confirmed}
                type="checkbox"
                onChange={(e) => consent(e.target.checked)}
              />{" "}
              I have permission to use this league export.
            </label>
            <Button disabled={!confirmed} onClick={() => access("save")}>
              Save to this workspace
            </Button>
            {confirmed && <DraftBoard league={preview} scope={scope} />}
            {confirmed && preview.roster.length > 0 && (
              <>
                <CustomScoring league={preview} />
                <LeagueStudies league={preview} developer={developer} />
              </>
            )}
            {confirmed && preview.teams.length >= 2 && (
              <ScheduleLuck league={preview} />
            )}
            {confirmed && developer && preview.roster.length > 0 && (
              <>
                <Dynasty league={preview} />
                <BestBall league={preview} />
              </>
            )}
            {confirmed && preview.roster.length > 0 && (
              <Waivers league={preview} />
            )}
            {confirmed && preview.roster.length >= 2 && (
              <Trades league={preview} />
            )}
            {confirmed && preview.teams.length >= 2 && (
              <Playoffs league={preview} />
            )}
          </>
        )}
      </fieldset>
      <p role="status">{message}</p>
    </details>
  );
}
