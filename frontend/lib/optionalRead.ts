/** Bound the caller's wait. Shared cache fills may finish after the deadline. */
export async function optionalRead<T>(
  label: string,
  timeoutMs: number,
  read: (signal: AbortSignal) => Promise<T>
): Promise<T | null> {
  const controller = new AbortController();
  const { signal } = controller;
  const deadline = setTimeout(() => controller.abort(), timeoutMs);
  const timeout = Symbol("timeout");
  const expired = new Promise<typeof timeout>((resolve) => {
    signal.addEventListener("abort", () => resolve(timeout), { once: true });
  });
  try {
    const result = await Promise.race([read(signal), expired]);
    if (result === timeout) {
      console.error(label, "timed out");
      return null;
    }
    return result;
  } catch (error) {
    console.error(label, "unavailable", error instanceof Error ? error.name : "unknown");
    return null;
  } finally {
    clearTimeout(deadline);
  }
}

/** Keep slow upstream phases distinguishable without logging queries or documents. */
export async function timedRead<T>(phase: string, read: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await read();
  } finally {
    const elapsedMs = Math.round(performance.now() - start);
    if (elapsedMs >= 1000) console.warn("Slow read", phase, elapsedMs, "ms");
  }
}
