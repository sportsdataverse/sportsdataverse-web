import { z } from "zod";
import { selectedStore } from "./selection.ts";
import type { BookmarkInput } from "../platform/schemas.ts";

const mailbox = z.string().regex(/^fixture-[a-f0-9]{32}@example\.invalid$/);
const proof = z.string().regex(/^proof_[A-Za-z0-9_-]{43}$/);
const session = z.string().regex(/^session_[A-Za-z0-9_-]{43}$/);
const key = z.object({ id: z.uuid(), token: z.string().regex(/^sdv_test_[A-Za-z0-9_-]{43}$/) });
const profile = z.object({
  actor: z.string().regex(/^fixture-[a-f0-9]{32}$/),
  tier: z.enum(["free", "academic", "plus", "pro", "scale", "team"]),
  keys: z.array(z.object({ id: z.uuid(), expires: z.iso.datetime({ offset: true }) })),
});

function check(value: string, schema: z.ZodString) {
  if (!schema.safeParse(value).success) throw new Error("Invalid synthetic credential");
  return value;
}

// Server-side contract for an isolated loopback runner. Never forward cookies,
// arbitrary URLs or authorization headers from an incoming request.
export function syntheticAccounts() {
  async function call<T>(method: string, path: string, schema: z.ZodType<T>, token?: string, body?: object) {
    const port = process.env.SDV_NEON_ACCOUNT_PORT ?? "";
    if (
      process.env.NODE_ENV !== "test" ||
      process.env.VERCEL ||
      process.env.SDV_SITE_STORE !== "neon-synthetic" ||
      !/^[1-9][0-9]{3,4}$/.test(port) ||
      +port < 1024 ||
      +port > 65535
    ) throw new Error("Isolated account runner required");
    const headers = new Headers();
    if (token !== undefined) headers.set("Authorization", "Bearer " + check(token, session));
    if (body) headers.set("Content-Type", "application/json");
    const response = await fetch("http://127.0.0.1:" + port + "/synthetic/" + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
      redirect: "error", credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (!response?.ok) throw new Error("Account request denied");
    const data = response.status === 204 ? null : await response.json().catch(() => undefined);
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new Error("Invalid account response");
    return parsed.data;
  }

  const me = (token: string) => call("GET", "me/profile", profile, token);
  const keyPath = (id: string) => "me/keys/" + z.uuid().parse(id);

  // Resolve on every operation. A session revoked through account recovery
  // must not continue writing under a cached member identity.
  async function member(token: string) {
    const { actor } = await me(token);
    const store = await selectedStore();
    if (!store) throw new Error("Isolated site store required");
    return { actor, store };
  }

  return {
    start(address: string, recovery = false) {
      return call("POST", "auth/start", z.object({ accepted: z.literal(true) }), undefined,
        { mailbox: check(address, mailbox), recovery });
    },
    exchange(value: string) {
      return call("POST", "auth/exchange", z.object({ session }), undefined, { proof: check(value, proof) });
    },
    me,
    logout: (token: string) => call("DELETE", "auth/session", z.null(), token),
    issue: (token: string) => call("POST", "me/keys", key, token),
    rotate: (token: string, id: string) => call("POST", keyPath(id) + "/rotate", key, token),
    revoke: (token: string, id: string) => call("DELETE", keyPath(id), z.null(), token),
    async submit(token: string, source: "join" | "survey", answers: unknown) {
      const { actor, store } = await member(token);
      return store.submit(actor, source, answers);
    },
    async save(token: string, bookmark: BookmarkInput) {
      const { actor, store } = await member(token);
      return store.insertBookmark(bookmark, actor);
    },
    async list(token: string) {
      const { actor, store } = await member(token);
      return store.listBookmarks(actor);
    },
    async remove(token: string, id: string) {
      const { actor, store } = await member(token);
      return store.deleteBookmark(id, actor);
    },
  };
}
