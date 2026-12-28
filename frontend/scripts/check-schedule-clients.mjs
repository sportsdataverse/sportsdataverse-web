// Run with Node 24, Python 3.10+ and R with jsonlite. No external requests.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clientDownload } from "../lib/scheduleClients.ts";
import { simulateRead } from "../lib/apiSandbox.ts";

const cwd = mkdtempSync(join(tmpdir(), "sdv-clients-"));
const write = (name, code) => writeFileSync(join(cwd, name), code);
try {
  const pages = [0, 3].map((offset) =>
    simulateRead({ season: 2025, limit: 3, offset }),
  );
  delete pages[0].data[0].home_score;
  write("fixture.json", JSON.stringify([...pages, simulateRead({}, true)]));
  for (const ext of ["py", "R", "ts"]) {
    const usage = {
      owner: "sample",
      tier: "pro",
      used: 0,
      quota: 1,
      metered: true,
    };
    write("schedule." + ext, await clientDownload(ext, usage, "sample").text());
  }
  write(
    "verify.py",
    `import json
from schedule import schedule, ScheduleError
with open("fixture.json") as f:
    pages = json.load(f)
def send(path, query, headers):
    assert path == "/v1/mbb/schedule" and headers == {"Authorization": "Bearer sample"}
    return pages[query["offset"] // 3]
rows = schedule(send, 2025, "sample")
assert [r.game_id for r in rows] == list(range(600,594,-1))
assert rows[0].home_score is None
try:
    schedule(lambda *_: pages[2], 2025)
except ScheduleError as exc:
    assert (exc.status, exc.retry_after) == (429, 30)
else:
    raise AssertionError()
`,
  );
  write(
    "verify.R",
    `source("schedule.R")
pages <- jsonlite::read_json("fixture.json", simplifyVector=FALSE)
send <- function(path, query, headers) {
  stopifnot(path == "/v1/mbb/schedule", headers$Authorization == "Bearer sample")
  pages[[1L + query$offset / 3L]]
}
rows <- schedule(send, 2025, "sample")
stopifnot(identical(rows$game_id,600:595), is.na(rows$home_score[1]))
err <- tryCatch(schedule(function(...) pages[[3]],2025),schedule_error=identity)
stopifnot(inherits(err,"schedule_error"), err$status == 429, err$retry_after == 30)
`,
  );
  execFileSync("python", ["verify.py"], { cwd, stdio: "inherit" });
  execFileSync("Rscript", ["--vanilla", "verify.R"], { cwd, stdio: "inherit" });
  execFileSync(
    process.execPath,
    [
      "node_modules/typescript/bin/tsc",
      "--ignoreConfig",
      "--noEmit",
      "--strict",
      "--target",
      "es2020",
      "--skipLibCheck",
      join(cwd, "schedule.ts"),
    ],
    { stdio: "inherit" },
  );
  console.log(
    "Python, R and TypeScript verified. Run test/scheduleClients.test.ts for the TypeScript runtime.",
  );
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
