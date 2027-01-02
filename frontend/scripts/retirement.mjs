// Operator-only read probes. Callers own the isolated test accounts and clients.
// Never pass credentials or driver diagnostics to the report.
async function probe(read) {
  try {
    return await read() === true ? "allowed" : "unknown";
  } catch (error) {
    // MongoDB Atlas also returns AtlasError 8000 for failed authentication.
    if (error?.code === 18 || (error?.code === 8000 &&
        /^bad auth : Authentication failed\.?$/i.test(error.message))) return "authentication";
    if (error?.code === 8000 && error.codeName === "AtlasError" &&
        /^cannot find user\b[^\r\n]{1,256}\breload\.?$/i.test(error.message)) return "removed";
    // After the first user-cache reload, Atlas can report a read-specific
    // permission denial on the same socket. Never accept this for reconnects.
    if (error?.code === 8000 && error.codeName === "AtlasError" &&
        typeof error.message === "string" &&
        /^user is not allowed to do action \[(?:find|listIndexes)\] on \[[^\r\n\]]{1,256}\]\.?$/i.test(error.message)) {
      return "permission";
    }
    if (error?.code === 13) return "permission";
    return "unknown";
  }
}

export async function observeRetirement({ retained, fresh, replacement }) {
  if (new Set([retained, fresh, replacement]).size !== 3 ||
      ![retained, fresh, replacement].every(read => typeof read === "function")) {
    throw new Error("Three separate probes required");
  }
  const check = () => Promise.all([retained, fresh, replacement].map(probe));
  const before = await check();
  if (before.some(result => result !== "allowed")) throw new Error("Incomplete baseline");

  // No mutation or automatic promotion. Check both an existing pool and a new
  // client after the operator retires the disposable login out of band.
  return async () => {
    const [existing, reconnect, control] = await check();
    const denied = (existing === "authentication" || existing === "permission" || existing === "removed") &&
      reconnect === "authentication" && control === "allowed";
    return { existing, reconnect, control, denied };
  };
}
