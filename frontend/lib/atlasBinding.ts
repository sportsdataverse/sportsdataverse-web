type Settings = Record<string, string | undefined>;
const trials = ["development", "preview"] as const;
const reject = (): never => { throw new Error("Invalid isolated MongoDB binding"); };

// Accept only canonical, environment-specific bindings in nonproduction.
// The deployment inventory must independently match the name to the approved
// Atlas project. Never pass a generic inherited URI to a trial driver.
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
    // An incomplete promotion could carry just the two legacy variable names.
    if (target === "production" && (
      trials.some(e => env.DB_NAME === "sdv_web_" + e) ||
      /^mongodb\+srv:\/\/sdv_(development|preview)_runtime:/i.test(env.MONGODB_URI ?? "")
    )) return reject();
    // A pulled shared URI must never silently turn a local dev session into an Atlas client.
    if (target === undefined &&
        !/^mongodb:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]+)?(?:\/[a-zA-Z0-9_-]*)?$/.test(env.MONGODB_URI ?? ""))
      return reject();
    return { uri: env.MONGODB_URI || "", db: env.DB_NAME || "", isolated: false };
  }
  if (present.length !== 1 || present[0] !== trial || env.MONGODB_DNS_SERVERS ||
      env.MONGODB_INDEX_MODE !== "verify") return reject();
  const prefix = "SDV_ATLAS_" + trial.toUpperCase();
  const host = env[prefix + "_HOST"];
  if (!host || !host.startsWith("sdv-web-" + trial + ".") ||
      !/^sdv-web-(?:development|preview)\.[a-z0-9]{5,32}\.mongodb\.net$/.test(host)) return reject();
  const db = "sdv_web_" + trial;
  const user = "mongodb+srv://sdv_" + trial + "_runtime:";
  const suffix = "@" + host + "/?authSource=admin&tls=true";
  const password = env[prefix + "_PASSWORD"];
  // A previous release reads the two standard names. Accept this representation
  // only when every character except the generated secret is independently known.
  if (env.MONGODB_URI !== undefined || env.DB_NAME !== undefined) {
    const uri = env.MONGODB_URI;
    const tail = suffix + "&maxPoolSize=2";
    if (!uri || password !== undefined || env.DB_NAME !== db ||
        !uri.startsWith(user) || !uri.endsWith(tail) ||
        !/^[a-f0-9]{72}$/.test(uri.slice(user.length, -tail.length))) return reject();
    return { uri, db, isolated: true };
  }
  if (!password || !/^[A-Za-z0-9_-]{32,128}$/.test(password)) return reject();
  return { uri: user + password + suffix, db, isolated: true };
}
