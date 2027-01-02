import test from "node:test";
import assert from "node:assert/strict";
import { commercialReview, useCases } from "../lib/commercialReview.ts";
import { TIERS, NOT_SOLD, ENTERPRISE_TERMS } from "../lib/tiers.ts";

const admin = { role: "admin", isOrgMember: true } as const;
const staff = { role: "member", isOrgMember: true, login: "reviewer" } as const;
const preview = { VERCEL_ENV: "preview", SDV_COMMERCIAL_REVIEW: "1", SDV_STAFF_LOGINS: "reviewer" };

test("plan visibility and checkout never release commercial drafts", () => {
  for (const host of ["production", "custom", "", undefined]) {
    const env = { ...preview, VERCEL_ENV: host, NODE_ENV: "production", SDV_FLAG_PRICING: "on", SDV_CHECKOUT_ENABLED: "1" };
    assert.equal(commercialReview(admin, env), false);
    assert.equal(commercialReview(staff, env), false);
  }
  assert.equal(commercialReview(admin, { ...preview, VERCEL_ENV: "production", NODE_ENV: "development" }), false);
  assert.equal(commercialReview(admin, { ...preview, SDV_COMMERCIAL_REVIEW: "on" }), false);
  assert.equal(commercialReview(admin, { VERCEL_ENV: "preview" }), false);
});

test("only current staff see the draft on explicitly enabled previews", () => {
  assert.equal(commercialReview(null, preview), false);
  assert.equal(commercialReview({ ...admin, isOrgMember: false }, preview), false);
  assert.equal(commercialReview({ ...staff, isOrgMember: false }, preview), false);
  assert.equal(commercialReview({ ...staff, login: "reader" }, preview), false);
  assert.ok(commercialReview(staff, preview));
  assert.ok(commercialReview(admin, preview));
  assert.ok(commercialReview(admin, { NODE_ENV: "development", SDV_COMMERCIAL_REVIEW: "1" }));
});

test("internal business use keeps the pricing page redistribution boundary", () => {
  assert.equal(TIERS.commercial.audience, "Internal business use");
  assert.ok(TIERS.commercial.priceFrom);
  assert.ok(ENTERPRISE_TERMS.some(t => t.includes("no bulk redistribution")));
  assert.ok(useCases.some(([, detail]) => detail.includes("No plan includes redistribution")));
  assert.ok(NOT_SOLD.some(t => t.includes("odds tables")));
});
