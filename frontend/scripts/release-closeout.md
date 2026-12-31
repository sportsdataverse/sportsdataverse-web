# Release closeout

Run `node scripts/release-closeout.mjs <input.json >closeout.json` from frontend.
The default is offline. Add `--refresh` with authenticated GitHub CLI access
to fetch only outstanding check runs from sportsdataverse/sportsdataverse-web.
Keep the input and output private. Provide a JSON object with these fields.

- `receipt` is the pre-merge output from review-receipt.mjs. Use lowercase GitHub check states.
- `merge` is the full squash commit ID. Record the latest production deployment under
  `production` as `{sha, state}`. Add `supersedes` equal to the squash ID only after
  confirming it is an ancestor of the newer production revision.
- `lastVerified` is optional. Supply `{sha, at}` from a successful public route read
  at the verified production revision. Use a UTC timestamp with timezone.
- `reports` is a list of `{id, head, base, summary}`. Supply a unique positive
  integer per lab attempt, the full reviewed and measured baseline commit IDs,
  and the Lighthouse summary.json object. Omit base when the revision is unknown.
  Incomplete runs retain null measurements. A changed baseline is a different
  commit and needs review, regardless of whether it is newer.
- `priorities` maps warning paths to follow-up IDs, such as
  `{"/data/budget":"W1689"}`. Unmapped warnings stay unassigned.

Archive one closeout per squash revision. Keep every rerun in the input.
The receipt remains the original decision. The top-level checks capture the
refreshed conclusions, including failures that complete after merge.
