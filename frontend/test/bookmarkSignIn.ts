import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Auth, customFetch, type AuthConfig } from "@auth/core";
import GitHub from "@auth/core/providers/github";
import { checkEnrollment, githubFixture, refreshFixture } from "../scripts/bookmark-auth.ts";

const origin = "https://fixture.invalid";
const issuer = "https://provider.invalid";

// Auth.js handles the CSRF, PKCE, state, callback and encrypted session cookie.
// Only the provider and server membership lookup are fixtures. No network IO.
export async function openSession(id: number, login: string, member = true,
  enrollment?: (subject: string) => Promise<unknown>) {
  const access = randomUUID();
  const directory = {
    profile: { id, login },
    membership: { state: member ? "active" : "pending", organization: { login: "sportsdataverse" } },
    available: true,
  };
  async function lookup(credential: string) {
    if (!directory.available || credential !== access) throw new Error("Fixture unavailable");
    return directory;
  }
  const config: AuthConfig = {
    trustHost: true, secret: randomUUID(),
    providers: [GitHub({
      enterprise: { baseUrl: issuer }, clientId: "fixture", clientSecret: randomUUID(),
      checks: ["state", "pkce"],
      async [customFetch](url, init) {
        assert.equal(String(url), issuer + "/login/oauth/access_token");
        assert.ok(new URLSearchParams(String(init?.body)).get("code_verifier"));
        return Response.json({ access_token: access, token_type: "bearer" });
      },
      userinfo: {
        async request({ tokens }: { tokens: { access_token?: string } }) {
          assert.equal(tokens.access_token, access);
          return { id, login };
        },
      },
    })],
    callbacks: {
      async jwt({ account, profile, token }) {
        const credential = account ? account.access_token : token.credential;
        const prior = account ? githubFixture(account, profile, account.access_token === access && member) : token.bookmark;
        const bookmark = await refreshFixture(prior, credential, lookup);
        if (!bookmark) return null;
        if (!enrollment) return { bookmark, credential };
        const generation = await checkEnrollment(bookmark.user.id, enrollment,
          account ? null : { generation: token.generation });
        return generation ? { bookmark, credential, generation } : null;
      },
      session({ session, token }) {
        return { expires: session.expires, ...token.bookmark as object,
          ...(enrollment ? { bookmarkGeneration: token.generation } : {}) };
      },
    },
  };
  const jar = new Map<string, string>();
  async function send(path: string, body?: URLSearchParams) {
    const response = await Auth(new Request(origin + "/auth/" + path, {
      headers: { cookie: [...jar.values()].join("; ") },
      method: body ? "POST" : "GET", body,
    }), config);
    for (const line of response.headers.getSetCookie()) jar.set(line.split("=")[0], line.split(";")[0]);
    return response;
  }
  const { csrfToken } = await (await send("csrf")).json();
  const request = await send("signin/github", new URLSearchParams({ csrfToken }));
  const redirect = new URL(request.headers.get("location")!);
  assert.equal(redirect.origin, issuer);
  const state = redirect.searchParams.get("state");
  assert.ok(state && redirect.searchParams.get("code_challenge"));
  const callback = await send("callback/github?" + new URLSearchParams({ code: "fixture", state }));
  assert.equal(new URL(callback.headers.get("location")!).pathname, "/");
  return { directory, read: async () => (await send("session")).json() };
}

export async function signIn(id: number, login: string, member = true) {
  return (await openSession(id, login, member)).read();
}
