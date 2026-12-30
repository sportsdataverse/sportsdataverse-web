/**
 * "This season" and "last season" for Ask, by the calendar in America/New_York.
 *
 * - Football (nfl, cfb): a season is named by the year it starts and runs September to February.
 * - College basketball (mbb, wbb): a season is named by the year it ends and runs November to April.
 * - Between seasons "this season" could be the one just played or the next, so it has no answer; "last season"
 *   is the one just played.
 */
export const ASK_TIME_ZONE = "America/New_York";

export function seasonsAt(schema: string, now: Date): { current: number | null; last: number } | null {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: ASK_TIME_ZONE, year: "numeric", month: "numeric" }).formatToParts(now);
  const get = (type: string) => Number(part.find((p) => p.type === type)!.value);
  const [year, month] = [get("year"), get("month")];
  if (schema === "nfl" || schema === "cfb") {
    if (month >= 9) return { current: year, last: year - 1 };
    if (month <= 2) return { current: year - 1, last: year - 2 };
    return { current: null, last: year - 1 };
  }
  if (schema === "mbb" || schema === "wbb") {
    if (month >= 11) return { current: year + 1, last: year };
    if (month <= 4) return { current: year, last: year - 1 };
    return { current: null, last: year };
  }
  return null;
}
