/** Bound the caller's wait. Shared cache fills may finish after the deadline. */
export async function optionalRead<T>(
  label: string,
  timeoutMs: number,
  read: (signal: AbortSignal) => Promise<T>
): Promise<T | null> {
  const controller = new AbortController();
  const { signal } = controller;
  const deadline = setTimeout(() => controller.abort(), timeoutMs);
  const expired = new Promise<null>((resolve) => {
    signal.addEventListener("abort", () => resolve(null), { once: true });
  });
  try {
    const result = await Promise.race([read(signal), expired]);
    if (result === null) console.error(label, "timed out");
    return result;
  } catch (error) {
    console.error(label, "unavailable", error instanceof Error ? error.name : "unknown");
    return null;
  } finally {
    clearTimeout(deadline);
  }
}
