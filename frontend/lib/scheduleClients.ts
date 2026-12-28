import { version } from "./apiSandbox.ts";
import { evidenceAccess } from "./workspaceEvidence.ts";

// Closed schema for the synthetic tutorial. Never interpolate a user-supplied operation.
const path = "/v1/mbb/schedule";
const schema = {
  game_id: "integer",
  season: "integer",
  game_date: "string",
  away_display_name: "string",
  home_display_name: "string",
  away_score: "integer?",
  home_score: "integer?",
} as const;
const fields = Object.entries(schema);
const language = {
  py: () => `from dataclasses import dataclass

VERSION = "${version}"

class ScheduleError(Exception):
    def __init__(self, status, retry_after=None):
        super().__init__("Schedule request failed")
        self.status, self.retry_after = status, retry_after

@dataclass(frozen=True)
class Game:
${fields.map(([key, kind]) => "    " + key + ": " + (kind === "string" ? "str" : "int") + (kind.endsWith("?") ? " | None" : "")).join("\n")}

def schedule(send, season, key=None):
    offset, games = 0, []
    while True:
        headers = {"Authorization": "Bearer " + key} if key else {}
        page = send("${path}", dict(season=season, limit=3, offset=offset), headers)
        if page.get("status") != 200:
            raise ScheduleError(page.get("status"), page.get("retryAfter"))
        if page.get("version") != VERSION or not isinstance(page.get("data"), list) or "next" not in page:
            raise ScheduleError(502)
        for row in page["data"]:
            if not isinstance(row, dict):
                raise ScheduleError(502)
${fields.map(([key, kind]) => "            if " + (kind.endsWith("?") ? 'row.get("' + key + '") is not None and ' : "") + 'type(row.get("' + key + '")) is not ' + (kind === "string" ? "str" : "int") + ":\n                raise ScheduleError(502)").join("\n")}
            games.append(Game(${fields.map(([key]) => 'row.get("' + key + '")').join(", ")}))
        cursor = page["next"]
        if cursor is None:
            return games
        if type(cursor) is not int or not offset < cursor <= 100:
            raise ScheduleError(502)
        offset = cursor
`,
  ts: () => `export const version = "${version}";
export type Game = {
${fields.map(([key, kind]) => "  " + key + ": " + (kind === "string" ? "string" : "number") + (kind.endsWith("?") ? " | null" : "") + ";").join("\n")}
};
export class ScheduleError extends Error {
  status: number;
  retryAfter?: number;
  constructor(status: number, retryAfter?: number) {
    super("Schedule request failed");
    this.status = status;
    this.retryAfter = retryAfter;
  }
}
type Send = (path: string, params: {season:number; limit:number; offset:number}, headers: Record<string,string>) =>
  Promise<{ status:number; version:string; data?:Record<string, unknown>[]; next?:number|null; retryAfter?:number }>;
export async function schedule(send: Send, season: number, key?: string): Promise<Game[]> {
  let offset = 0;
  const games: Game[] = [];
  for (;;) {
    const page = await send("${path}", { season, limit:3, offset }, key ? {Authorization:"Bearer "+key} : {});
    if (page.status !== 200) throw new ScheduleError(page.status, page.retryAfter);
    if (page.version !== version || !Array.isArray(page.data)) throw new ScheduleError(502);
    for (const row of page.data) {
      if (!row || ${fields.map(([key, kind]) => (kind === "string" ? "typeof row." + key + ' !== "string"' : "(row." + key + " != null && !Number.isSafeInteger(row." + key + "))" + (kind.endsWith("?") ? "" : " || row." + key + " == null"))).join(" ||\n          ")}) throw new ScheduleError(502);
      games.push({
${fields.map(([key, kind]) => "        " + key + ": " + (kind.endsWith("?") ? "(row." + key + " ?? null) as number | null" : "row." + key + " as " + (kind === "string" ? "string" : "number")) + ",").join("\n")}
      });
    }
    if (page.next === null) return games;
    if (typeof page.next !== "number" || !Number.isInteger(page.next) || page.next <= offset || page.next > 100) throw new ScheduleError(502);
    offset = page.next;
  }
}
`,
  R: () => `schema_version <- "${version}"
schedule_error <- function(status, retry_after = NULL) {
  stop(structure(list(message = "Schedule request failed", call = NULL, status = status,
                      retry_after = retry_after), class = c("schedule_error", "error", "condition")))
}

schedule <- function(send, season, key = "") {
  games <- data.frame(${fields.map(([key, kind]) => key + " = " + (kind === "string" ? "character()" : "integer()")).join(",\n                      ")})
  scalar <- function(x, text, optional) {
    if (optional && is.null(x)) return(NA_integer_)
    if (length(x) != 1L || is.na(x)) schedule_error(502)
    if (text && is.character(x)) return(x)
    if (!text && is.numeric(x) && is.finite(x) && abs(x) <= .Machine$integer.max && trunc(x) == x) return(as.integer(x))
    schedule_error(502)
  }
  offset <- 0L
  repeat {
    headers <- if (nzchar(key)) list(Authorization = paste("Bearer", key)) else list()
    page <- send("${path}", list(season = season, limit = 3L, offset = offset), headers)
    if (!isTRUE(page$status == 200)) schedule_error(page$status, page$retryAfter)
    if (!identical(page$version, schema_version) || !is.list(page$data) || !"next" %in% names(page)) schedule_error(502)
    for (row in page$data) {
      if (!is.list(row)) schedule_error(502)
      games <- rbind(games, data.frame(
${fields.map(([key, kind]) => "        " + key + ' = scalar(row[["' + key + '"]], ' + (kind === "string" ? "TRUE" : "FALSE") + ", " + (kind.endsWith("?") ? "TRUE" : "FALSE") + ")").join(",\n")}
      ))
    }
    cursor <- page[["next"]]
    if (is.null(cursor)) return(games)
    cursor <- scalar(cursor, FALSE, FALSE)
    if (cursor <= offset || cursor > 100L) schedule_error(502)
    offset <- cursor
  }
}
`,
};

export function clientDownload(ext: string, usage: unknown, owner: string) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (!Object.hasOwn(language, ext))
    return new Response(null, { status: 404, headers });
  if (!owner || evidenceAccess(usage, owner) !== "available")
    return new Response(null, { status: 403, headers });
  headers.set(
    "Content-Disposition",
    'attachment; filename="schedule.' + ext + '"',
  );
  headers.set("Content-Type", "text/plain; charset=utf-8");
  return new Response(language[ext as keyof typeof language](), { headers });
}
