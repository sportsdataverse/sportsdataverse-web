import { readShelf, type Entry } from "./projectShelf.ts";
import { byId } from "./toolDirectory.ts";

export type Handoff = {
  version: 2;
  projects: Entry[];
  notes: string;
  slots: { id: string; project: string; tool: string }[];
  suffix: boolean;
};

const paired = new Set(["reconcile", "drift", "joins", "merge", "stack"]);
const bytes = (text: string) => new TextEncoder().encode(text);
const limit = 128 * 1024;

export function slotsFor(projects: Entry[]): Handoff["slots"] {
  const slots: Handoff["slots"] = [];
  for (const entry of projects) {
    for (const tool of entry.project.ids) {
      if (byId.get(tool)?.input !== "Local files") continue;
      const count = paired.has(tool) ? 2 : 1;
      for (let i = 0; i < count; i++)
        slots.push({ id: "input-" + (slots.length + 1), project: entry.name, tool });
    }
  }
  return slots;
}

export function prepareHandoff(entries: Entry[], notes: string, suffix: boolean, publicOnly: boolean): Handoff {
  const projects = publicOnly ? entries.filter(e => !slotsFor([e]).length)
    .map(({ project }, i) => ({ name: "Public project " + (i + 1), project })) : entries;
  return { version: 2, projects, notes: publicOnly ? "" : notes, slots: slotsFor(projects), suffix };
}

function ordered(value: Handoff) {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
      : item);
}

function validate(value: Handoff) {
  if (value?.version !== 2 || !Array.isArray(value.projects) || typeof value.notes !== "string" ||
      value.notes.length > 2000 || typeof value.suffix !== "boolean")
    throw new Error("Check the handoff version and note length.");
  const projects = readShelf(JSON.stringify(value.projects));
  if (!projects?.length) throw new Error("Include valid named projects with supported tool steps.");
  // Reject hidden fields, mismatched file slots and ambiguous project names.
  const clean = prepareHandoff(projects, value.notes, value.suffix, false);
  if (ordered(clean) !== ordered(value)) throw new Error("Unexpected project fields or file slots.");
  return clean;
}

function envelope(value: Handoff, checksum: string) {
  return JSON.stringify({ handoff: value, checksum });
}

export function packageBytes(value: Handoff) {
  return bytes(envelope(value, "0".repeat(64))).length;
}

async function checksum(value: Handoff) {
  const hash = await crypto.subtle.digest("SHA-256", bytes(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}

export async function writeHandoff(value: Handoff) {
  const clean = validate(value);
  if (packageBytes(clean) > limit) throw new Error("Reduce this handoff to 128 KiB or less.");
  return envelope(clean, await checksum(clean));
}

export async function readHandoff(raw: string): Promise<Handoff> {
  if (bytes(raw).length > limit) throw new Error("Use a handoff up to 128 KiB.");
  const data = JSON.parse(raw);
  if (!data?.handoff || typeof data.checksum !== "string" || Object.keys(data).length !== 2)
    throw new Error("Choose a version 2 project handoff.");
  const clean = validate(data.handoff);
  if (await checksum(clean) !== data.checksum) throw new Error("Checksum mismatch. Request a new copy.");
  return clean;
}
