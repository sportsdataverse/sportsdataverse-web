import { z } from "zod";
const metric = z.enum(["points", "rebounds", "assists", "minutes"]);
const value = z.number().finite().min(0).max(500);
const revision = z.strictObject({
  version: z.string().regex(/^[a-zA-Z0-9._-]{1,32}$/),
  published: z.string().datetime(),
  day: z.iso.date(),
  reason: z.enum([
    "initial",
    "stat review",
    "scoring correction",
    "minutes correction",
  ]),
  source: z.enum(["Approved box score", "Fictional example"]),
  available: z.array(metric).max(4),
  values: z.strictObject({
    points: value.optional(),
    rebounds: value.optional(),
    assists: value.optional(),
    minutes: value.optional(),
  }),
});
export const archive = z
  .array(
    z.strictObject({
      label: z.string().trim().min(1).max(64),
      nba: z
        .strictObject({
          game: z.string().regex(/^[1-9][0-9]{0,11}$/),
          player: z.string().regex(/^[1-9][0-9]{0,11}$/),
        })
        .optional(),
      versions: z
        .array(revision)
        .min(2)
        .max(10)
        .refine(
          (list) =>
            new Set(list.map((r) => r.version)).size === list.length &&
            list.every(
              (r, i) =>
                r.day === list[0].day &&
                r.source === list[0].source &&
                Date.parse(r.day) <= Date.parse(r.published) &&
                (!i ||
                  Date.parse(list[i - 1].published) < Date.parse(r.published)),
            ),
        ),
    }),
  )
  .min(1)
  .max(25);

export function comparisons(raw: unknown, now: number) {
  return archive.parse(raw).flatMap(({ label, versions, nba }) => {
    const dates = versions.filter((v) => Date.parse(v.published) <= now);
    // Keep every side of a multi-version comparison within the current grant.
    const permitted = metric.options.filter((k) =>
      dates.every((d) => d.available.includes(k)),
    );
    return dates.slice(1).map((after, i) => {
      const before = dates[i];
      const rows = permitted.map((field) => {
        const a = before.values[field],
          b = after.values[field];
        return {
          field,
          before: a ?? null,
          after: b ?? null,
          status:
            a === undefined || b === undefined
              ? "Coverage gap"
              : a === b
                ? "Unchanged"
                : "Corrected",
        };
      });
      return {
        label,
        day: after.day,
        source: after.source,
        nba: after.source === "Approved box score" ? nba : undefined,
        reason: after.reason,
        from: before.version,
        to: after.version,
        start: before.published,
        end: after.published,
        rows,
      };
    });
  });
}
export const example = [
  {
    label: "Harbor · guard 12",
    versions: [
      {
        day: "2025-03-10",
        version: "v1",
        published: "2025-03-11T00:30:00Z",
        source: "Fictional example",
        reason: "initial",
        available: ["points", "assists", "rebounds"],
        values: { points: 18, assists: 4 },
      },
      {
        day: "2025-03-10",
        version: "v2",
        published: "2025-03-12T09:00:00Z",
        source: "Fictional example",
        reason: "scoring correction",
        available: ["points", "assists", "rebounds"],
        values: { points: 19, assists: 4, rebounds: 5 },
      },
    ],
  },
];
