import type { EmbedStore } from "./managedEmbed.ts";

type Record = {
  id: string; version: number; active: boolean; tier: string; startsAt: Date; endsAt: Date;
  redistributionApproved: boolean; origins: string[];
  proofs: { origin: string; digest: string; expiresAt: Date }[];
  diagnostics?: { served: number; denied: number; failed: number; lastAttempt: Date };
};

async function records() {
  const { connectToDatabase } = await import("./mongodb.ts");
  return (await connectToDatabase()).db.collection<Record>("workspace_managed_embeds");
}

// Staged until the trusted contract publisher and proof issuer exist.
// No provisioning or grant issuance route is exposed by the web app.
export function managedStore(): EmbedStore | undefined {
  if (process.env.SDV_MANAGED_EMBEDS !== "1") return undefined;
  return {
    async authorize({ id, version, origin }, digest, now) {
      const collection = await records();
      const scope = {
        id, version, active: true, tier: "commercial", redistributionApproved: true,
        startsAt: { $lte: now }, endsAt: { $gt: now }, origins: origin,
      };
      const projection = { proofs: 0, diagnostics: 0 };
      if (!digest) return collection.findOne(scope, { projection });
      const expiresAt = { $gt: now, $lte: new Date(now.getTime() + 120000) };
      return collection.findOneAndUpdate({
        ...scope, proofs: { $elemMatch: { digest, origin, expiresAt } },
      }, { $pull: { proofs: { digest } } }, { projection, returnDocument: "after" });
    },
    async record({ id, version }, status) {
      await (await records()).updateOne({ id, version }, {
        $inc: { ["diagnostics." + status]: 1 }, $set: { "diagnostics.lastAttempt": new Date() },
      });
    },
  };
}
