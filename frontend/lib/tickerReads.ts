import { cache } from "react";
import packageTotals from "@content/packageSnapshot.json";
import { packageSnapshot } from "@lib/packageSnapshot";
import { getSiteFacts } from "@lib/siteFacts";

// All visitors see the same dated aggregate. A missing figure never triggers a live read.
export const tickerPackages = cache(() => packageSnapshot(packageTotals));

/**
 * Resolve the two optional warehouse reads before compiling a slow article.
 * Their deadlines keep running while compilation holds the thread.
 */
export const tickerReads = cache(async () => ({
  packages: tickerPackages(),
  facts: await getSiteFacts(),
}));
