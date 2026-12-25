import { useState } from "react";
import { Loader2, Play, Terminal } from "lucide-react";
import type useQueryExecution from "@hooks/useQueryExecution";
import { Button } from "@components/ui/button";
import { CardHeader, CardTitle } from "@components/ui/card";

function rowCount(count: number) {
  return count.toLocaleString("en-US") + (count === 1 ? " row" : " rows");
}

export default function QueryResultsHeader({ execution }: { execution: ReturnType<typeof useQueryExecution> }) {
  const { result, running, sqlResult, sqlBusy, runSql, showRaw } = execution;
  const [open, setOpen] = useState(false);
  const [sql, setSql] = useState("SELECT *\nFROM result\nLIMIT 100");
  if (!result) return null;
  const empty = !result.data.length;

  return (
    <CardHeader className="gap-2 pb-3">
      <CardTitle className="flex flex-wrap items-center gap-2 font-display text-base">
        <span role="status">
          {sqlResult ? (
            <>
              SQL returned {rowCount(sqlResult.rowCount)}
              {sqlResult.rowCount > sqlResult.rows.length
                ? " · showing the first " + sqlResult.rows.length.toLocaleString("en-US")
                : ""}
            </>
          ) : "API returned " + rowCount(result.count)}
        </span>
        <span className="break-all font-mono text-xs font-normal text-muted-foreground">
          {sqlResult ? "API returned " + rowCount(result.count) + " · " : ""}
          {result.schema_name}.{result.table}
        </span>
        {sqlResult ? (
          <Button variant="ghost" size="sm" onClick={showRaw} disabled={sqlBusy} className="font-mono text-xs">
            back to raw rows
          </Button>
        ) : null}
        <Button
          variant={open ? "secondary" : "outline"}
          size="sm"
          className="gap-2 font-mono text-xs sm:ml-auto"
          aria-expanded={open && !empty}
          disabled={empty}
          onClick={() => setOpen(value => !value)}
        >
          <Terminal className="size-3.5" /> SQL on result
        </Button>
      </CardTitle>
      {open && !empty ? (
        <div className="flex flex-col items-start gap-2">
          <p className="font-mono text-xs text-muted-foreground">
            Query the API rows as <code>result</code> with DuckDB in your browser.
          </p>
          <textarea
            aria-label="SQL on API rows"
            value={sql}
            onChange={e => setSql(e.target.value)}
            onKeyDown={e => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void runSql(sql);
            }}
            rows={4}
            spellCheck={false}
            className="w-full rounded-md border border-input bg-card p-3 font-mono text-xs"
          />
          <Button size="sm" onClick={() => runSql(sql)} disabled={sqlBusy || running} className="gap-2">
            {sqlBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            Run SQL
          </Button>
        </div>
      ) : null}
    </CardHeader>
  );
}
