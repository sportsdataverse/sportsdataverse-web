/** Bare aggregate only. The directory remains the authority on which listings are public. */
export type PackageSnapshot = { count: number; asOf: string };

const week = 7 * 24 * 60 * 60 * 1000;

export function packageSnapshot(input: unknown, now = Date.now()): PackageSnapshot | null {
  if (!input || typeof input !== "object" || Object.keys(input).length !== 2) return null;
  const { count, asOf } = input as Partial<PackageSnapshot>;
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0 ||
      typeof asOf !== "string") return null;
  const at = Date.parse(asOf);
  if (!Number.isFinite(at) || new Date(at).toISOString() !== asOf ||
      !Number.isFinite(now) || at > now || now - at >= week) return null;
  return { count, asOf };
}

export function packageCaption({ count, asOf }: PackageSnapshot) {
  return `${count} open-source ${count === 1 ? "package" : "packages"} as of ${asOf.slice(0, 10)} UTC`;
}
