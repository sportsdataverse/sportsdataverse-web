import { prelaunch } from "../lib/prelaunch.ts";

for (const { name, issues } of await prelaunch()) {
  if (issues.length) {
    console.error("HOLD", name, issues.join(". "));
    process.exitCode = 1;
  } else {
    console.log("PASS", name);
  }
}
