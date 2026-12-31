# Public package total

The ticker, /about and /stats show the public directory count with a UTC observation date. This date comes from the HTTP Date header on a successful anonymous GET to https://www.sportsdataverse.org/api/packages. It is independent of the warehouse heartbeat. The directory remains live and uses the existing visibility rules, including legacy listings.

On Vercel production, `npm run build` first requests that directory once from the serving deployment. The refresh has an eight-second timeout and a 2 MiB response limit. Only the count and timestamp go into the new build. Preview and local builds skip the network step. Production builds never commit to the repository.

To update the fallback, run `node --experimental-strip-types scripts/package-snapshot.mjs` in frontend, review `content/packageSnapshot.json` and commit it. Manual failures exit nonzero. A failed production refresh keeps the checked-in snapshot. Invalid, future, or seven-day-old figures are omitted at render time. Previously rendered pages retain their dated figure until revalidation or redeploy.

This removes package count queries from shared page renders. The cached warehouse heartbeat still reads MongoDB on refresh, and the public directory and its API still need their storage backend.
