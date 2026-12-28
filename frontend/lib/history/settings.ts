import type { Definition } from "./catalog.ts";

// Save only registered controls from a successful run. Exclude supplied
// datasets so the settings file can travel independently of private records.
function names(def: Definition) {
  return Object.keys(def.fields).filter(field => field !== "dataset");
}

export function settingsFile(name: string, def: Definition, params: Record<string, FormDataEntryValue>) {
  return JSON.stringify({ name, version: 1,
    settings: Object.fromEntries(names(def).map(field => [field, params[field]])) }, null, 2);
}

export function readSettings(name: string, def: Definition, text: string): Record<string, string> | null {
  if (!def.settings || text.length > 16000) return null;
  try {
    const file = JSON.parse(text);
    if (file.name !== name || file.version !== 1 || !file.settings || typeof file.settings !== "object") return null;
    const fields = names(def);
    if (Object.keys(file.settings).length !== fields.length) return null;
    for (const field of fields) {
      const value = file.settings[field];
      const options = def.fields[field].options;
      if (typeof value !== "string" || !value || value.length > 1000 || (options && !options.includes(value))) return null;
    }
    return file.settings;
  } catch { return null; }
}
