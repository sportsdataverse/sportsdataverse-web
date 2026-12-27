# Managed chart delivery pilot

Leave `SDV_MANAGED_EMBEDS` unset until the PR-29 publisher and proof issuer are approved. The web app cannot issue credentials or grant redistribution rights. Free attributed images stay at /data/embeds.

## Publication

Create a unique index for (id, version) in the web database collection `workspace_managed_embeds` before provisioning. Publish a UUID, positive integer version, organization, tier commercial, active status, BSON startsAt and endsAt, exact HTTPS origins, redistributionApproved, brand and palette. Set a listed public chart ID and the reviewed CSV digest from publicCharts.ts. Approved fields must include season, team_abbreviation, stat_name and value. Only five public aggregates render. Never insert raw private data. A brand may contain up to 20 letters, digits, spaces, periods or dashes. Available palettes are blue, green and orange.

Publish a new version for any change to content, display or approved fields. Deactivate old approvals synchronously on withdrawal or contract termination, remove their proofs and recheck every tier or domain change. Expire and prune proofs independently. The trusted issuer must create an unpredictable single-use bearer proof of at least 32 random bytes, encoded as unpadded base64url. Store only the SHA-256 hex digest, exact origin and BSON expiresAt no more than 120 seconds out in the matching version's proofs array. Verify the signed partner session and customer contract before issuing each proof. Domain checks alone cannot establish authorization.

## Integration

The partner site obtains a fresh proof from its own authorized backend on every image load. Use a CORS GET with credentials omitted to `https://www.sportsdataverse.org/api/managed/charts/{id}/{version}`. Supply the proof in the Authorization bearer header. Never add credentials to a URL or persist them. Set an image's source to an object URL for the PNG blob, revoke the URL on disposal, include the public chart text alternative and keep the SportsDataverse attribution visible.

Diagnostics count served, denied and failed image requests by configuration version, with the most recent attempt time. Do not log proofs or grant contents. Before launch, test grant consumption, revocation, approval expiry, origin mismatch and diagnostics against an isolated store. No image response includes the configuration or a raw data download.
