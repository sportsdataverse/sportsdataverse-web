# Record review evidence before merging

Use Node 24 from the frontend checkout. This offline command reads a local JSON
snapshot and writes the receipt to stdout. It cannot merge, fetch or comment.
Keep the files outside the repository. See the capture fixture in
[review-receipt.test.mjs](review-receipt.test.mjs) for the input format.

    node scripts/review-receipt.mjs < review.json > receipt.json

Populate the snapshot from the latest pull request head and base. Review all
pages of GitHub check runs, branch protection, rulesets, review decisions,
threads and the PR commit list. Use one latest check per context and exact
required names, with lowercase GitHub statuses and conclusions. Set complete
only after verifying all pages and the current branch rules. Treat an
ambiguous context or authority as incomplete. Capture decisions from the
review summaries (quota, cancelled, skipped, pending or reviewed). Record a
thread’s prior resolution from the previous snapshot and include the fixing
commit for accepted feedback. Keep IDs and commit hashes, omit comment bodies.

Record changed routes and exercised journeys separately, including each test’s
revision. Supply a note for each round with the actual head and base tested.
Recalculate a small independent sum or page count. Supply the human review
recommendation and rationale. The receipt records missing evidence as holds
(exit 1) or rejects malformed inputs. A passing snapshot is a recommendation
only. Recheck the head and live merge requirements before merging.
