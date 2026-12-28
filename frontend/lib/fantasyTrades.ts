import { z } from "zod";
import type { League } from "./leagueImport.ts";
import {
  activeRosters,
  bestLineup,
  id,
  lineupSchema,
  unique,
} from "./fantasyLineup.ts";

const offer = z.strictObject({ team: id, send: z.array(id).min(1).max(600) });
const form = lineupSchema.extend({ trade: z.tuple([offer, offer]) });

export function tradePreview(league: League, input: unknown) {
  const q = form.parse(input);
  const squads = activeRosters(
    league,
    q,
    q.trade.map((s) => s.team),
  );
  unique(q.trade.flatMap((s) => s.send));
  const outgoing = q.trade.map((side, i) =>
    side.send.map((player) => {
      const p = squads[i].find((p) => p.player === player);
      if (!p) throw Error("Player not on sending roster");
      return p;
    }),
  );
  return q.trade.map((side, i) => {
    const before = bestLineup(squads[i], q.slots);
    const after = bestLineup(
      [
        ...squads[i].filter((p) => !outgoing[i].includes(p)),
        ...outgoing[1 - i],
      ],
      q.slots,
    );
    return {
      team: side.team,
      before: before.points,
      after: after.points,
      change:
        before.points === null || after.points === null
          ? null
          : +(after.points - before.points).toFixed(4),
      bench: after.bench.map((p) => p.player + (p.bye ? " (bye)" : "")),
      starters: q.slots.map((s) => ({
        Slot: s.slot,
        Before: before.assigned.get(s.slot)?.player ?? "Vacant",
        After: after.assigned.get(s.slot)?.player ?? "Vacant",
      })),
    };
  });
}
