import { statSync, readFileSync } from "node:fs";
import { meterComparison } from "../lib/meterComparison.ts";
import { quotaReplay } from "../lib/quotaReplay.ts";

try {
  const [mode, file] = process.argv.slice(2);
  if (process.argv.length !== 4 || !["meter", "quota"].includes(mode)) throw Error();
  const stat = statSync(file);
  if (!stat.isFile() || stat.size > 524288) throw Error();
  const sample = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  const report = mode === "meter" ? meterComparison(sample) : quotaReplay(sample);
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  process.exitCode = report.reasons.length ? 1 : 0;
} catch {
  process.stderr.write("Invalid aggregate input. See docs/usage-evidence.md.\n");
  process.exitCode = 2;
}
