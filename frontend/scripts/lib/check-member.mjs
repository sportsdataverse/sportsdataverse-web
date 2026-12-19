import assert from "node:assert/strict";

export const memberQuery = "/api/platform/query/run?schema=cfb&table=team_summaries_weekly&through_week=5&select=team_id,pos_team&limit=1";

// Exercise the same session and one-row read in disposable CI sessions and
// after interactive production sign-in. Never print cookies, users or rows.
export async function checkMember(request) {
  const options = { maxRedirects: 0, timeout: 15000 };
  const session = await request.get("/api/auth/session", options);
  assert.equal(session.status(), 200, "Session endpoint unavailable");
  assert.ok((await session.json())?.isOrgMember === true, "Expected organization membership");

  const response = await request.get(memberQuery, options);
  assert.equal(response.status(), 200, "Member warehouse read failed");
  const { data } = await response.json();
  assert.ok(Array.isArray(data) && data.length === 1 && data[0]?.team_id != null &&
    typeof data[0].pos_team === "string" && data[0].pos_team.trim(), "Expected one named CFB team");
  return data[0];
}
