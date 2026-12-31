import { readFileSync, statSync } from "node:fs";
import { pilotDecision } from "../lib/pilotDecision.ts";

try {
  const path = process.argv[2];
  if (!path || process.argv.length !== 3) throw Error();
  const stat = statSync(path);
  if (!stat.isFile() || stat.size > 262144) throw Error();
  const json = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
  const packet = pilotDecision(JSON.parse(json));
  process.stdout.write(JSON.stringify(packet, null, 2) + "\n");
  process.exitCode = packet.decision === "HOLD" ? 1 : 0;
} catch {
  // Never print the input, its location, or a parser exception with a payload fragment.
  console.error("HOLD. Expected one local pilot decision file (UTF-8 JSON up to 256 KiB). See docs/pilot-decision.md.");
  process.exitCode = 2;
}
