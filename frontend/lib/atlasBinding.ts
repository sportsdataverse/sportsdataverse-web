type Settings = Record<string, string | undefined>;
const trials = ["development", "preview"] as const;
const reject = (): never => { throw new Error("Invalid isolated MongoDB binding"); };

// Do not parse an inherited URI for a trial. Build it from an environment-specific
// hostname and a password with no URI metacharacters. The deployment inventory
// must independently pin the exact hostname to its approved project.
export function atlasBinding(env: Settings) {
  const target = env.VERCEL_ENV;
  if (env.VERCEL_TARGET_ENV !== undefined && env.VERCEL_TARGET_ENV !== target) return reject();
  const trial = trials.find(name => name === target);
  const present = trials.filter(name => {
    const prefix = "SDV_ATLAS_" + name.toUpperCase();
    return env[prefix + "_HOST"] !== undefined || env[prefix + "_PASSWORD"] !== undefined;
  });
  if (!trial) {
    if (present.length || (target !== undefined && target !== "production") ||
        (target === undefined && env.VERCEL === "1")) return reject();
    // A pulled shared URI must never silently turn a local dev session into an Atlas client.
    if (target === undefined &&
        !/^mongodb:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]+)?(?:\/[a-zA-Z0-9_-]*)?$/.test(env.MONGODB_URI ?? ""))
      return reject();
    return { uri: env.MONGODB_URI || "", db: env.DB_NAME || "", isolated: false };
  }
  if (present.length !== 1 || present[0] !== trial || env.MONGODB_URI !== undefined ||
      env.DB_NAME !== undefined || env.MONGODB_DNS_SERVERS || env.MONGODB_INDEX_MODE !== "verify")
    return reject();
  const prefix = "SDV_ATLAS_" + trial.toUpperCase();
  const host = env[prefix + "_HOST"];
  const password = env[prefix + "_PASSWORD"];
  if (!host || !host.startsWith("sdv-web-" + trial + ".") ||
      !/^sdv-web-(?:development|preview)\.[a-z0-9]{5,32}\.mongodb\.net$/.test(host) ||
      !password || !/^[A-Za-z0-9_-]{32,128}$/.test(password)) return reject();
  return {
    uri: "mongodb+srv://sdv_" + trial + "_runtime:" + password + "@" + host + "/?authSource=admin&tls=true",
    db: "sdv_web_" + trial, isolated: true,
  };
}
