import { z } from "zod";

// The web console's normalized frame format. Resume IDs track deliveries,
// while play IDs stay stable across retries and scoring revisions.
export const resumeId = z.string().regex(/^[A-Za-z0-9_.:-]{1,100}$/);
export const frame = z.object({
  cursor: resumeId,
  presentationMs: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
  reset: z.boolean().optional(),
  plays: z.array(z.object({
    id: z.string().min(1).max(100),
    order: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    clock: z.string().max(50),
    text: z.string().max(500),
  })).max(300),
});
export type LiveFrame = z.infer<typeof frame>;
export type Play = LiveFrame["plays"][number];

export function timeline(current: readonly Play[], update: LiveFrame) {
  const byId = new Map((update.reset ? [] : current).map(play => [play.id, play]));
  for (const play of update.plays) {
    const old = byId.get(play.id);
    if (!old || old.revision < play.revision) byId.set(play.id, play);
  }
  return [...byId.values()].sort((a,b) => a.order - b.order || a.id.localeCompare(b.id)).slice(-300);
}
