import { encode, decode } from "next-auth/jwt";
import { createHmac } from "node:crypto";
import { snapshot } from "./leagueHub.ts";
import { board } from "./draftBoard.ts";
import { league } from "./leagueImport.ts";

export function leagueKey(secret: string, owner: string) {
  return createHmac("sha256", secret)
    .update("fantasy-import-v1:" + owner)
    .digest("hex");
}
export async function vault(
  secret: string,
  owner: string,
  input: unknown,
  developer = false,
) {
  const options = { secret, salt: "league:" + leagueKey(secret, owner) };
  if (input && typeof input === "object" && "snapshot" in input) {
    if (!developer) throw Error("Requires Developer");
    const opts = { ...options, salt: "hub:" + options.salt };
    if (typeof input.snapshot === "string") {
      const decoded = await decode({ ...opts, token: input.snapshot });
      return { snapshot: snapshot(decoded?.snapshot) };
    }
    return {
      token: await encode({
        ...opts,
        maxAge: 86400,
        token: { snapshot: snapshot(input.snapshot) },
      }),
    };
  }
  if (input && typeof input === "object" && "draft" in input) {
    const opts = { ...options, salt: "draft:" + options.salt };
    if (typeof input.draft === "string") {
      const decoded = await decode({ ...opts, token: input.draft });
      return { draft: board(decoded?.draft).data };
    }
    return {
      token: await encode({
        ...opts,
        maxAge: 86400,
        token: { draft: board(input.draft).data },
      }),
    };
  }
  if (typeof input === "string") {
    const opened = await decode({ ...options, token: input });
    return { league: league.parse(opened?.rosterExport) };
  }
  return {
    token: await encode({
      ...options,
      maxAge: 86400,
      token: { rosterExport: league.parse(input) },
    }),
  };
}
