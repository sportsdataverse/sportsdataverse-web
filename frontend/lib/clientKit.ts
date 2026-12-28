import type { Query } from "./workspaceQuery.ts";
import type { Diagnostic } from "./requestInspector.ts";
import { fields, tutorialUrl } from "./publicTutorial.ts";

export function supportCase(entry: Diagnostic, reference: string) {
  if (!/^[a-f0-9-]{36}$/i.test(reference))
    throw Error("Invalid case reference");
  return JSON.stringify(
    {
      client: "sdv-workspace/1",
      reference,
      request: {
        league: entry.league,
        limit: entry.limit,
        descending: entry.descending,
        filter: entry.filter,
      },
      response: {
        status: entry.status,
        rowCount: entry.rowCount,
        elapsedMs: entry.durationMs,
      },
      fixture: {
        method: "POST",
        path: "/api/account/workspace",
        body: {
          action: "query",
          league: entry.league,
          table: "schedule",
          limit: entry.limit,
          column: entry.filter ? "season" : "",
          operator: entry.filter || "eq",
          value: entry.filter ? "2025" : "",
          order: "game_id",
          descending: entry.descending,
        },
        mock:
          entry.status >= 400
            ? { message: "Synthetic request failure" }
            : { data: [{ game_id: 1, season: 2025 }] },
      },
    },
    null,
    2,
  );
}

function names(s: string) {
  const out = s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (
    out.some((n) => !/^[a-z][a-z0-9_]{0,62}$/.test(n)) ||
    new Set(out).size !== out.length ||
    out.length > 40
  )
    throw Error("Choose up to 40 distinct lowercase column names.");
  return out;
}

export function contract(
  query: Query,
  columns: string,
  nullable: string,
  unique: string,
) {
  const required = names(columns),
    optional = names(nullable),
    key = names(unique);
  if (
    !required.length ||
    !key.length ||
    ![...optional, ...key].every((n) => required.includes(n)) ||
    key.some((n) => optional.includes(n))
  )
    throw Error(
      "Include each field in Required columns and keep the unique key non-null.",
    );
  const sample = [1, 2].map((i) =>
    Object.fromEntries(
      required.map((n) => [n, optional.includes(n) && i === 2 ? null : i]),
    ),
  );
  return `// ${query.league} saved query. Run node contract.mjs [response.json].
import fs from "node:fs";
const rules=${JSON.stringify({ required, optional, key, limit: query.limit })};
const fixture=${JSON.stringify({ data: sample.slice(0, query.limit) })};
const {data}=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],"utf8")):fixture;
if(!Array.isArray(data)||data.length>rules.limit)throw Error("Unexpected page size or data shape");
const seen=new Set();
for(const [i,row] of data.entries()){
 if(!row||typeof row!=="object"||Array.isArray(row))throw Error("Expected object at row "+i);
 for(const name of rules.required){
  if(!Object.hasOwn(row,name))throw Error("Missing "+name+" at row "+i);
  if(row[name]===null&&!rules.optional.includes(name))throw Error("Unexpected null for "+name+" at row "+i);
 }
 const parts=rules.key.map(k=>row[k]);
 if(!parts.every(v=>typeof v==="string"||typeof v==="number"&&Number.isFinite(v)))throw Error("Invalid key at row "+i);
 const id=JSON.stringify(parts);
 if(seen.has(id))throw Error("Duplicate "+rules.key.join(",")+" at row "+i);
 seen.add(id);
}
console.log("Checked",data.length,"rows");
`;
}

// The export contains a fixed public endpoint. The workbook only reads the local CSV.
export const excelSource = `import csv, json, os
from pathlib import Path
from tempfile import NamedTemporaryFile
from http.client import HTTPSConnection

fields = ${JSON.stringify(fields)}
def refresh(rows, output):
    if not isinstance(rows,list) or not rows or len(rows)>3:
        raise ValueError("Unexpected page")
    with NamedTemporaryFile(mode="w",encoding="utf-8-sig",newline="",dir=output.parent,delete=False) as f:
        tmp = Path(f.name)
        try:
            writer = csv.writer(f)
            writer.writerow(fields)
            for row in rows:
                values = [row[k] for k in fields]
                if any(type(v) not in (int, str, type(None)) for v in values):
                    raise ValueError("Invalid score record")
                writer.writerow(["'" + v if isinstance(v,str) and v.lstrip().startswith(("=", "+", "-", "@")) else v for v in values])
        except Exception:
            f.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        tmp.replace(output)
    finally:
        tmp.unlink(missing_ok=True)

if __name__ == "__main__":
    api = HTTPSConnection("data.sportsdataverse.org", timeout=15)
    try:
        api.request("GET", "${tutorialUrl().replace("https://data.sportsdataverse.org", "")}",headers={"Authorization":"Bearer "+os.environ["SDV_API_KEY"]})
        response = api.getresponse()
        if response.status != 200:
            raise RuntimeError("API status " + str(response.status))
        refresh(json.loads(response.read(262144))["data"],Path("sdv-scores.csv"))
    finally:
        api.close()
`;
// Buffer the bounded three-game CSV so Power Query releases the source file
// before the next atomic replacement, including after reopening the workbook.
export const excelQuery = `let
  Contents = Binary.Buffer(File.Contents(ScoresPath)),
  Source = Csv.Document(Contents, [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
  Header = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
  Scores = Table.TransformColumnTypes(Header, {{"game_date", type date}, {"home_score", Int64.Type}, {"away_score", Int64.Type}}, "en-US")
in
  Scores`;
