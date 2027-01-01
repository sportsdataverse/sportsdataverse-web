// Invented aggregate observations and placeholder links for unit tests only.
// No service has been contacted. Do not use these records as launch evidence.
export function syntheticPilot(now = Date.now()) {
  const at = (minutes: number) => new Date(now - minutes * 60000).toISOString().slice(0, 19) + "Z";
  const link = (suffix: number) => "https://github.com/saiemgilani/ClaudeCowork/issues/999999999" + suffix;
  return {
    scope: { audience: "invite-only", plans: ["scale"], datasets: ["nba-team-stats"],
      seasons: [{ dataset: "nba-team-stats", years: [2024, 2025] }] },
    capacity: {
      evidence: link(1), lastSample: at(1), intervalSeconds: 300, belowThresholdSeconds: 1800,
      threshold: 80, limit: 100, servers: 2, peakByServer: [48, 64], pilotRequests: 200,
      missingBuckets: 0, comparableTraffic: true,
    },
    freshness: [{ evidence: link(2), dataset: "nba-team-stats", populatedSeasons: [2024, 2025], updatedAt: at(120), windowMinutes: 1440 }],
    rights: [{ evidence: link(3), dataset: "nba-team-stats", mode: "historical", approved: true, approvedSeasons: [2024, 2025] }],
    persistence: {
      evidence: link(4), environment: "staging", signedInAt: at(2880), returnedAt: at(1440),
      sameAccount: true, authenticated: true,
    },
    usage: {
      evidence: link(5), metered: 100, independentlyCounted: 100, independentSource: "client",
      sameWindow: true,
    },
    support: { evidence: link(6), redacted: true, tier: "scale", limit: "monthly", rpm: 450, minuteUsed: 1, quota: 100, used: 100, observed: 429, replayed: 429 },
    payment: [{
      evidence: link(7), plan: "scale", environment: "sandbox", failedAt: at(125), paidAt: at(120),
      upgrade: { signedIn: true, termsVersion: "v1", termsAcceptedAt: at(121), declinedAt: at(115),
        retainedPlan: "scale", unchangedLimits: true },
      entitledAfterFailure: false, entitledAfterSuccess: true, membershipChanges: 1,
    }],
  };
}
