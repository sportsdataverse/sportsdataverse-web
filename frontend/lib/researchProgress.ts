import type { ResearchPlan } from "./researchPlan.ts";
import { SITE } from "./metadata.ts";

export type Progress = { done: string[]; notes: string };
export const noteLimit = 4000;
export const fileLimit = 64 * 1024;
export const blank: Progress = { done: [], notes: "" };

// Only import notes and completion state. All links and citations come from
// the current public release catalog, never from an opened file.
export function saveProgress(plan: ResearchPlan, progress: Progress) {
  return JSON.stringify({ version: 1, path: plan.path, pins: plan.sources.map(s => s.sha256),
    done: progress.done, notes: progress.notes }, null, 2);
}

export function restoreProgress(plan: ResearchPlan, text: string): Progress {
  const data = JSON.parse(text);
  if (data?.version !== 1 || data.path !== plan.path ||
      JSON.stringify(data.pins) !== JSON.stringify(plan.sources.map(s => s.sha256)) ||
      typeof data.notes !== "string" || data.notes.length > noteLimit ||
      !Array.isArray(data.done) || data.done.length > plan.steps.length ||
      new Set(data.done).size !== data.done.length ||
      !data.done.every((id: unknown) => plan.steps.some(step => step.id === id))) {
    throw new Error("This file does not match the checklist and its releases.");
  }
  return { done: data.done, notes: data.notes };
}

export function researchBrief(plan: ResearchPlan, {done, notes}: Progress) {
  return [plan.title, plan.url, "", plan.caution, "",
    ...plan.steps.map(s => (done.includes(s.id) ? "[x] " : "[ ] ") + s.label + "\n" + SITE + s.href),
    "", "Notes", notes, "", "Sources", plan.attribution,
    ...plan.sources.map(s => s.file + "\n" + s.url + "\nSHA-256 " + s.sha256), ""].join("\n");
}
