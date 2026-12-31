import { readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { restoreDrill } from "../lib/restoreDrill.ts";

const controls = z.strictObject({
  isolatedTarget: z.boolean(),
  scopedCredentials: z.boolean(),
  encryptionVerified: z.boolean(),
  authorizationParity: z.boolean(),
  deletionReplayed: z.boolean(),
  monitoringTested: z.boolean(),
  independentReview: z.boolean(),
  temporaryCopiesTracked: z.boolean(),
});
const schema = z.strictObject({ drill: z.unknown(), controls });

export function migrationCheck(input) {
  const { drill, controls: checks } = schema.parse(input);
  const report = restoreDrill(drill);
  const missing = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  return {
    ...report, missing,
    status: report.holds.length || missing.length ? "HOLD" : "REVIEW",
    cutoverAuthorized: false,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const file = process.argv[2];
    const info = statSync(file);
    if (process.argv.length !== 3 || !info.isFile() || info.size > 1048576) throw new Error();
    const report = migrationCheck(JSON.parse(readFileSync(file, "utf8")));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === "HOLD" ? 1 : 0;
  } catch {
    console.error("Expected one aggregate rehearsal JSON file. See migration-check.md.");
    process.exitCode = 2;
  }
}
