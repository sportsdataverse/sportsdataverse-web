# Reporting a security concern

Use [Report a vulnerability](https://github.com/sportsdataverse/sportsdataverse-web/security/advisories/new) to reach the repository's security administrators privately. The primary contact is @saiemgilani. Please do not file a public issue or include user records, tokens, private logs or credentials.

Describe the affected feature, approximate time in UTC, the version if known, expected behavior and impact. Use synthetic examples. Stop if another person's data appears. Do not access, export or modify it. Keep follow-up in the private report.

## Maintainer response

1. Acknowledge the report privately. Assign a lead and a second responder, then record a timeline and decisions in restricted storage. Minimize access and preserve relevant evidence.
2. Assess affected users, environments, processors and data classes. Contain the affected operation, limit access and rotate affected credentials when appropriate. Involve privacy and legal contacts promptly to assess notification duties.
3. Test remediation with synthetic accounts in an isolated environment. For a restore, reconcile changes and deletions before enabling writes. Record the reviewed revision, deployment and rollback decision.
4. Verify recovery independently and monitor through representative load. Coordinate any disclosure privately with the reporter. Track remaining actions with owners and deadlines.

Request independent review for changes to access, personal data, release automation or production permissions. This is advisory. A bot skip is not approval. Resolve actionable comments, test the combined revision and review late results before closing the release.
