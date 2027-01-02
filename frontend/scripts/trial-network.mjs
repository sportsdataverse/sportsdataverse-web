// Operator-only TLS check. Never authenticate or change a network rule.
import { connect } from "node:tls";
import { isIPv4 } from "node:net";
import { resolveSrv } from "node:dns/promises";

function handshake(host) {
  return new Promise(resolve => {
    const socket = connect({ host, port: 27017, servername: host, rejectUnauthorized: true });
    const timer = setTimeout(() => finish("unknown"), 6000);
    function finish(result) {
      clearTimeout(timer);
      socket.destroy();
      resolve(result);
    }
    socket.once("secureConnect", () => finish(socket.authorized ? "connected" : "unknown"));
    socket.once("error", error => finish(error.code === "ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR"
      ? "peer-alert" : "unknown"));
    socket.once("close", () => finish("unknown"));
  });
}

// Supply fresh project inventory separately for each trial. An alert alone
// cannot identify the reason for a failed handshake or prove isolation.
export async function trialNetwork({ target, host, users, rules }, lookup = resolveSrv, probe = handshake) {
  const hold = { result: "inconclusive", trafficAuthorized: false };
  if (!["development", "preview"].includes(target) || typeof host !== "string" ||
      !host.startsWith("sdv-web-" + target + ".") ||
      !/^sdv-web-(development|preview)\.[a-z0-9]{5,32}\.mongodb\.net$/.test(host) ||
      !Array.isArray(rules)) return hold;
  const preview = target === "preview";
  if (preview ? users !== 0 || rules.length !== 0 :
    users !== 1 || rules.length !== 1 || typeof rules[0] !== "string" ||
    !rules[0].endsWith("/32") || !isIPv4(rules[0].slice(0, -3))) return hold;
  try {
    const records = await lookup("_mongodb._tcp." + host);
    const suffix = host.slice(host.indexOf("."));
    if (records.length !== 3 || new Set(records.map(r => r.name)).size !== 3 ||
        !records.every(({ name, port }) => port === 27017 && typeof name === "string" &&
          name.endsWith(suffix) && /^[a-z0-9-]{1,63}$/.test(name.slice(0, -suffix.length)))) return hold;
    const observations = await Promise.all(records.map(r => probe(r.name)));
    if (!observations.every(v => v === (preview ? "peer-alert" : "connected"))) return hold;
    return { result: preview ? "empty-rules-and-peer-alerts" : "verified-tls", members: 3, trafficAuthorized: false };
  } catch {
    return hold;
  }
}
