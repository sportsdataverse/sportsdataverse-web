import type { StudyManifest } from "@lib/studyManifest";

type Step = StudyManifest["steps"][number];
const revision = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;

export function orderedSteps(study: StudyManifest) {
  const available = new Set(study.inputs.map(s => s.label));
  const remaining = new Set(study.steps);
  const ordered: Step[] = [];
  while (remaining.size) {
    const next = [...remaining].find(s => s.requires.every(r => available.has(r)));
    if (!next) throw new Error("Check for missing dependencies or circular references.");
    available.add(next.id);
    ordered.push(next);
    remaining.delete(next);
  }
  return ordered;
}

export function lintManifest(m: unknown): string[] {
  const errors: string[] = [];
  const study = (m ?? {}) as StudyManifest;
  const text = (v: unknown, max = 500) => typeof v === "string" && !!v.trim() && v.length <= max;
  const names = new Set<string>();
  function check(value: unknown, path: string) {
    if (!value) errors.push("Check " + path + ".");
  }
  function unique(id: string, path: string, scope = names) {
    check(text(id, 64) && !scope.has(id), path + " (unique, 1–64 characters)");
    scope.add(id);
  }
  check(study.version === 1, "version (expected 1)");
  check(text(study.question, 200), "question");
  check(text(study.population), "population");
  check(text(study.exclusions), "exclusions");
  check(study.seed === null || Number.isSafeInteger(study.seed), "seed (integer or null)");
  function items<T>(list: T[], key: string) {
    if (!Array.isArray(list) || list.length > 100 || (!list.length && key !== "parameters")) {
      check(false, key + " (up to 100 entries)");
      return [];
    }
    return list;
  }
  const inputs = items(study.inputs, "inputs");
  const steps = items(study.steps, "steps");
  inputs.forEach((s, i) => {
    const path = "input " + (i + 1);
    unique(s?.label, path + " label");
    check(text(s?.source), path + " source");
    check(text(s?.edition), path + " edition");
    check(typeof s?.hash === "string" && /^[a-f0-9]{64}$/.test(s.hash), path + " SHA-256");
  });
  steps.forEach((s, i) => unique(s?.id, "step " + (i + 1) + " ID"));
  steps.forEach((s, i) => {
    const path = "step " + (i + 1);
    check(typeof s?.revision === "string" && revision.test(s.revision), path + " revision (x.y.z)");
    check(Array.isArray(s?.requires) && s.requires.length > 0 && s.requires.length <= 200 &&
      s.requires.every(r => names.has(r)) && new Set(s.requires).size === s.requires.length, path + " dependencies");
    check(Number.isSafeInteger(s?.rows) && s.rows >= 0, path + " rows");
  });
  const params = new Set<string>(), measures = new Set<string>();
  items(study.parameters, "parameters").forEach((p, i) => {
    const path = "parameter " + (i + 1);
    unique(p?.name, path + " name", params);
    check(text(p?.value), path + " value");
    check(typeof p?.override === "boolean", path + " origin");
  });
  items(study.measures, "measures").forEach((v, i) => {
    const path = "measure " + (i + 1);
    unique(v?.name, path + " name", measures);
    check(text(v?.formula), path + " formula");
    check(text(v?.unit), path + " unit");
    check(Number.isInteger(v?.decimals) && v.decimals >= 0 && v.decimals <= 15, path + " decimals (0–15)");
    check(Number.isFinite(v?.value), path + " value");
    check(Number.isFinite(v?.tolerance) && v.tolerance >= 0, path + " tolerance");
  });
  if (!errors.length) {
    try { orderedSteps(study); }
    catch { errors.push("Circular dependency in replay steps."); }
  }
  return errors;
}

export function compatible(local: string, required: string) {
  if (!revision.test(local)) return false;
  const parts = required.split(".").map(Number);
  for (const [i, n] of local.split(".").map(Number).entries()) if (n !== parts[i]) return n > parts[i];
  return true;
}

export type Evidence = {
  hashes: Map<string, string>; revisions: Map<string, string>;
  counts: Map<string, string>; measures: Map<string, string>;
};
type Status = "reproducible" | "changed" | "unresolved";
type Result = { kind: string; name: string; state: Status; reason: string };

// Compare the decimal strings exactly at the tolerance boundary (for example, 1.1 − 1).
function closeEnough(a: number, b: number, tolerance: number) {
  const parts = [a, b, tolerance].map(n => {
    const [digits, exp = "0"] = String(n).split("e");
    const [whole, fraction = ""] = digits.split(".");
    return { units: BigInt(whole + fraction), scale: +exp - fraction.length };
  });
  const least = Math.min(...parts.map(p => p.scale));
  const [x, y, limit] = parts.map(p => p.units * 10n ** BigInt(p.scale - least));
  return (x >= y ? x - y : y - x) <= limit;
}

export function checkReplay(study: StudyManifest, e: Evidence) {
  const results: Result[] = [];
  const passed = new Set<string>();
  for (const s of study.inputs) {
    const hash = e.hashes.get(s.label);
    const matches = s.hash === hash;
    if (matches) passed.add(s.label);
    results.push({ kind: "input", name: s.label, state: matches ? "reproducible" : hash ? "changed" : "unresolved",
      reason: matches ? "Verified" : hash ? "Hash mismatch" : "Missing input" });
  }
  for (const s of orderedSteps(study)) {
    const count = e.counts.get(s.id);
    const reason = !compatible(e.revisions.get(s.id) ?? "", s.revision) ? "Need revision " + s.revision + " or later" :
      !s.requires.every(r => passed.has(r)) ? "Waiting on dependencies" :
      !count || !/^\d+$/.test(count) || !Number.isSafeInteger(+count) ? "Enter a whole row count" : "";
    const matches = !reason && Number(count) === s.rows;
    if (matches) passed.add(s.id);
    results.push({ kind: "step", name: s.id, state: reason ? "unresolved" : matches ? "reproducible" : "changed",
      reason: reason || (matches ? "Count matched" : "Count changed") });
  }
  const ready = passed.size === study.steps.length + study.inputs.length;
  for (const m of study.measures) {
    const raw = e.measures.get(m.name);
    const valid = ready && raw && /^-?\d+(\.\d+)?$/.test(raw) && Number.isFinite(+raw);
    const within = valid && closeEnough(+raw, m.value, m.tolerance);
    results.push({ kind: "measure", name: m.name, state: !valid ? "unresolved" : within ? "reproducible" : "changed",
      reason: !ready ? "Check earlier stages" : !valid ? "Enter a decimal value" : within ? "Within tolerance" : "Outside tolerance" });
  }
  return {
    results, restart: results.find(r => r.state !== "reproducible"),
    reproducible: results.filter(r => r.state === "reproducible"),
    changed: results.filter(r => r.state === "changed"),
    unresolved: results.filter(r => r.state === "unresolved"),
  };
}
