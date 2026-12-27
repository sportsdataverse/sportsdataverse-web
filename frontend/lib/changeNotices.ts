// Finalized results and published dataset revisions only. Fixture events
// deliberately have no play, clock, possession or real-time score payloads.
export const changeSamples = [
  { type: "corrected-game", title: "Corrected game", effective: "2025-06-26", version: "game-101.v2" },
  { type: "new-season", title: "New season", effective: "2025-10-20", version: "season-2026.v1" },
  { type: "retrained-model", title: "Retrained model", effective: "2025-07-01", version: "model.v3" },
  { type: "schema-revision", title: "Schema revision", effective: "2025-07-10", version: "schema.v4" },
  { type: "final-result", title: "Final result", effective: "2025-06-24", version: "game-101.v1" },
] as const;
export type ChangeType = typeof changeSamples[number]["type"];

export function notice(source: string, type: ChangeType) {
  const sample = changeSamples.find(s => s.type === type);
  if (!sample) throw new Error("Unsupported event");
  return { ...sample, source, id: ["sample", source, type, sample.version].join("/") };
}
export type ChangeNotice = ReturnType<typeof notice>;
type Attempt = { event: ChangeNotice; at: string; status: "Previewed" | "Retry pending"; attempts: number };
export type Subscription = {
  source: string; selected: ChangeType[]; paused: boolean; history: Attempt[];
};

export function previewNotice(state: Subscription, event: ChangeNotice, at: string, failed: boolean, retry = false): Subscription {
  if (state.paused || state.source !== event.source || !state.selected.includes(event.type)) return state;
  const previous = state.history.find(item => item.event.id === event.id);
  if (retry ? previous?.status !== "Retry pending" : !!previous) return state;
  const attempt: Attempt = {
    event: previous?.event ?? event, at, status: failed ? "Retry pending" : "Previewed",
    attempts: (previous?.attempts ?? 0) + 1,
  };
  return { ...state, history: [attempt, ...state.history.filter(item => item.event.id !== event.id)] };
}
