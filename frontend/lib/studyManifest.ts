import { parseCsv } from "./csvProfile.ts";

export type StudyManifest = {
  version: 1;
  question: string;
  population: string;
  exclusions: string;
  inputs: { label: string; source: string; edition: string; hash: string }[];
  steps: { id: string; revision: string; requires: string[]; rows: number }[];
  parameters: { name: string; value: string; override: boolean }[];
  measures: { name: string; formula: string; unit: string; decimals: number; value: number; tolerance: number }[];
  seed: number | null;
};

export const exampleStudy: StudyManifest = {
  version: 1,
  question: "Which league scored more?",
  population: "2024 · North and South · all teams",
  exclusions: "Preseason games omitted",
  inputs: [{ label: "scores", source: "Sample scores", edition: "2024.1",
    hash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" }],
  steps: [{ id: "clean", revision: "1.0.0", requires: ["scores"], rows: 3 },
    { id: "sum", revision: "1.0.0", requires: ["clean"], rows: 2 }],
  parameters: [{ name: "overtime", value: "yes", override: true }],
  measures: [{ name: "points", formula: "sum(score)", unit: "points", decimals: 0, value: 220, tolerance: 0 }],
  seed: 42,
};

const specs = {
  inputs: "label,source,edition,hash",
  steps: "id,revision,requires,rows",
  parameters: "name,value,origin",
  measures: "name,formula,unit,decimals,value,tolerance",
};
export const sections = Object.entries(specs) as [keyof typeof specs, string][];
export type Draft = Record<keyof typeof specs | "seed" | "question" | "population" | "exclusions", string>;

export const exampleDraft: Draft = {
  question: exampleStudy.question, population: exampleStudy.population, exclusions: exampleStudy.exclusions,
  seed: String(exampleStudy.seed), inputs: "scores,Sample scores,2024.1," + exampleStudy.inputs[0].hash,
  steps: "clean,1.0.0,scores,3\nsum,1.0.0,clean,2",
  parameters: "overtime,yes,override", measures: "points,sum(score),points,0,220,0",
};

function numeric(value: string) {
  if (!/^-?\d+(\.\d+)?$/.test(value) || !Number.isFinite(Number(value)))
    throw new Error("Fill all numeric fields with finite decimal numbers.");
  return Number(value);
}

export function draftStudy(d: Draft): StudyManifest {
  const question = d.question.trim();
  if (!question || question.length > 180) throw new Error("Enter a question of 1–180 characters.");
  function rows(key: keyof typeof specs) {
    return parseCsv(specs[key] + "\n" + d[key].trim()).rows.map(row => row.map(s => s.trim()));
  }
  const study: StudyManifest = {
    version: 1, question, population: d.population.trim(), exclusions: d.exclusions.trim(),
    seed: d.seed.trim() ? numeric(d.seed.trim()) : null,
    inputs: rows("inputs").map(([label, source, edition, hash]) => ({
      label, source: /^(?:[a-z]:[\\/]|[\\/]|~\/|file:)/i.test(source) ? label : source, edition, hash,
    })),
    steps: rows("steps").map(([id, revision, requires, count]) =>
      ({ id, revision, requires: requires.split(/\s+/), rows: numeric(count) })),
    parameters: !d.parameters.trim() ? [] : rows("parameters").map(([name, value, origin]) => {
      if (origin !== "default" && origin !== "override") throw new Error("Set parameter origin to default or override.");
      return { name, value, override: origin === "override" };
    }),
    measures: rows("measures").map(([name, formula, unit, decimals, value, tolerance]) =>
      ({ name, formula, unit, decimals: numeric(decimals), value: numeric(value), tolerance: numeric(tolerance) })),
  };
  if (/(?:[a-z]:[\\/](?!\/)|\\\\|file:|(?:^|["\s])~?\/\w)/i.test(JSON.stringify(study)))
    throw new Error("Use input labels instead of private paths in the brief.");
  return study;
}

export function citations(study: StudyManifest) {
  const sources = new Map<string, string>();
  for (const { source, edition } of study.inputs)
    sources.set(JSON.stringify([source, edition]), source + " · " + edition);
  return [...sources.values()];
}
