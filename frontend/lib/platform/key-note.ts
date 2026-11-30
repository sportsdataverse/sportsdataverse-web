/** The optional free-text label on a delegated key (recipient, purpose).
 *  Trimmed and capped at the Data API's 500 characters. The cap counts code
 *  points, as pydantic does, so a supplementary character (emoji) is never cut
 *  in half the way a UTF-16 `slice` would. Anything not a string is dropped. */
export function keyNote(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  return Array.from(raw.trim()).slice(0, 500).join("") || undefined;
}
