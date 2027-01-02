import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { test } from "node:test";

const host = "https://signin.example.invalid";
const bearer = "synthetic-only-token";

test("GitHub sign-in, session refresh and sign-out through the app's real Auth.js handlers", async (t) => {
  // Node's test runner isolates this file. No parent OAuth, proxy or database settings.
  const env = process.env;
  process.env = {
    NODE_ENV: "test",
    NEXTAUTH_SECRET: crypto.randomUUID(),
    GITHUB_ID: "synthetic-client",
    GITHUB_SECRET: crypto.randomUUID(),
    SDV_SIGNUP_ENABLED: "0",
    SDV_DATA_API_URL: "https://unused.example.invalid",
  };
  // Supply the extension that Next's bundler normally resolves.
  const hooks = registerHooks({
    resolve(name, context, next) {
      return next(/^next\/(server|headers|navigation)$/.test(name) ? name + ".js" : name, context);
    },
  });
  t.after(() => {
    hooks.deregister();
    process.env = env;
  });
  const calls: string[] = [];
  let challenge = "";
  let revoked = false;
  t.mock.method(globalThis, "fetch", async (target: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(target, init);
    const url = new URL(req.url);
    const key = req.method + " " + url.origin + url.pathname;
    if (key === "POST https://github.com/login/oauth/access_token") {
      const body = new URLSearchParams(await req.text());
      assert.equal(body.get("code"), "synthetic-code");
      assert.equal(body.get("redirect_uri"), host + "/api/auth/callback/github");
      const verifier = body.get("code_verifier");
      assert.ok(verifier);
      assert.equal(createHash("sha256").update(verifier).digest("base64url"), challenge);
      calls.push(key);
      return Response.json({ access_token: bearer, token_type: "bearer" });
    }
    // The app handles lookup failures. Count only calls that passed the transport assertions.
    assert.equal(req.headers.get("Authorization"), "Bearer " + bearer);
    calls.push(key);
    if (key === "GET https://api.github.com/user") {
      return Response.json({ id: 123, login: "DemoReader", name: "Demo", email: "demo@example.invalid" });
    }
    if (key === "GET https://api.github.com/user/memberships/orgs/sportsdataverse") {
      return revoked ? new Response(null, { status: 404 }) : Response.json({ state: "active", role: "member" });
    }
    if (key === "GET https://api.github.com/search/issues") return Response.json({ total_count: 0 });
    throw new Error("Unmocked request");
  });
  const { handlers } = await import("../lib/auth.ts");
  const { NextRequest } = await import("next/server");
  const jar = new Map<string, string>();
  async function visit(action: string, fields?: Record<string, string>) {
    const headers = new Headers({ cookie: Array.from(jar, ([k, v]) => k + "=" + v).join("; ") });
    const req = new NextRequest(host + "/api/auth/" + action, {
      method: fields ? "POST" : "GET", headers, body: fields ? new URLSearchParams(fields) : undefined,
    });
    const res = await (fields ? handlers.POST : handlers.GET)(req);
    for (const line of res.headers.getSetCookie()) {
      const pair = line.split(";")[0];
      const sep = pair.indexOf("=");
      const name = pair.slice(0, sep);
      const value = pair.slice(sep + 1);
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    return res;
  }
  async function csrf() {
    const { csrfToken } = await (await visit("csrf")).json();
    assert.ok(csrfToken);
    return csrfToken;
  }
  const callbackUrl = host + "/packages";
  const start = await visit("signin/github", { csrfToken: await csrf(), callbackUrl });
  const authorize = new URL(start.headers.get("location")!);
  assert.equal(authorize.origin + authorize.pathname, "https://github.com/login/oauth/authorize");
  assert.equal(authorize.searchParams.get("client_id"), "synthetic-client");
  assert.equal(authorize.searchParams.get("scope"), "read:user read:org");
  assert.equal(authorize.searchParams.get("code_challenge_method"), "S256");
  challenge = authorize.searchParams.get("code_challenge") ?? "";
  assert.ok(challenge);
  const result = await visit("callback/github?code=synthetic-code");
  assert.equal(result.headers.get("location"), callbackUrl);
  const session = await (await visit("session")).json();
  assert.equal(session.provider, "github");
  assert.equal(session.login, "DemoReader");
  assert.equal(session.owner, "gh:demoreader");
  assert.equal(session.isOrgMember, true);
  assert.equal(session.role, "member");
  assert.equal(session.isContributor, true);
  assert.ok(!JSON.stringify(session).includes(bearer));
  assert.equal(calls.length, 3);

  revoked = true;
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  t.mock.timers.tick(31 * 60 * 1000);
  const renewed = await (await visit("session")).json();
  assert.equal(renewed.owner, session.owner);
  assert.equal(renewed.isOrgMember, false);
  assert.equal(renewed.isContributor, false);
  assert.equal(renewed.role, null);
  assert.equal(calls.length, 5);
  await visit("signout", { csrfToken: await csrf(), callbackUrl });
  assert.equal(await (await visit("session")).json(), null);
  assert.deepEqual(calls, [
    "POST https://github.com/login/oauth/access_token",
    "GET https://api.github.com/user",
    "GET https://api.github.com/user/memberships/orgs/sportsdataverse",
    "GET https://api.github.com/user/memberships/orgs/sportsdataverse",
    "GET https://api.github.com/search/issues",
  ]);
});
