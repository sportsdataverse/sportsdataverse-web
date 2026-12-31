import { csvLimits, type parseCsv } from "./csvProfile.ts";
import { csvCell } from "./workspaceQuery.ts";

type Sheet = ReturnType<typeof parseCsv>;
// Distinguish literal apostrophe-prefixed formulas from protected raw input.
function encode(value: string, max: number) {
  if (value.length >= max && /^'*[\s\p{Cc}]*[=+@-]/u.test(value)) return null;
  return csvCell(/^'+[\s\p{Cc}]*[=+@-]/u.test(value) ? "'" + value : value);
}

export function selectedCsv(sheet: Sheet, include: (source: number) => boolean) {
  const headers = sheet.headers.map(h => encode(h, 120));
  if (headers.includes(null)) return { error: "A protected header would exceed 120 characters. Shorten the header." };
  const lines = [headers.join(",")];
  const encoder = new TextEncoder();
  let bytes = encoder.encode(lines[0]).length;
  for (let source = 1; source <= sheet.rows.length; source++) {
    if (!include(source)) continue;
    const values = sheet.rows[source - 1].map(cell => encode(cell, 16384));
    if (values.includes(null)) return { error: "A protected value would exceed 16,384 characters. Shorten the field." };
    const line = values.join(",");
    bytes += encoder.encode(line).length + 2;
    if (bytes > csvLimits.bytes) return { error: "Output exceeds 2 MiB. Use a smaller input." };
    lines.push(line);
  }
  return { csv: lines.join("\r\n") };
}
