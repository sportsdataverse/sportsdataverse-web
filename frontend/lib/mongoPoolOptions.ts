/** Per server, per client. Monitoring sockets are separate. MONGODB_MAX_POOL_SIZE
 * accepts integers 1–20. An absent or malformed override retains the default. */
export function mongoPoolOptions(uri: string, override?: string) {
  const value = override?.trim() ?? "";
  const max = /^(?:[1-9]|1[0-9]|20)$/.test(value) ? Number(value) : 5;
  const limits = {
    maxPoolSize: max,
    minPoolSize: 0,
    maxConnecting: 1,
    maxIdleTimeMS: 60_000,
    waitQueueTimeoutMS: 5_000,
  };

  // Driver options override query options. Preserve stricter positive URI
  // limits (zero means unbounded) including for multi-host connection strings.
  const start = uri.indexOf("?");
  if (start !== -1) {
    const query = new URLSearchParams(uri.slice(start + 1));
    for (const [name, raw] of query) {
      const bound = Number(raw);
      if (!Number.isSafeInteger(bound) || bound <= 0) continue;
      switch (name.toLowerCase()) {
        case "maxpoolsize": limits.maxPoolSize = Math.min(limits.maxPoolSize, bound); break;
        case "maxidletimems": limits.maxIdleTimeMS = Math.min(limits.maxIdleTimeMS, bound); break;
        case "waitqueuetimeoutms": limits.waitQueueTimeoutMS = Math.min(limits.waitQueueTimeoutMS, bound); break;
      }
    }
  }
  return limits;
}
