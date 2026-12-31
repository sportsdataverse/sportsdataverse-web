// Recompute on every refresh. Retrying the last row may remove the last page.
export function pendingRemovalPage(raw: string | null, total: number, limit: number) {
  const pages = Math.max(1, Math.ceil(total / limit));
  const requested = Number(raw);
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1;
  return { page, pages, skip: (page - 1) * limit };
}
