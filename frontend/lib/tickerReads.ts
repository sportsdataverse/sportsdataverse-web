import { cache } from "react";
import { connectToDatabase } from "@lib/mongodb";
import { packageCount } from "@lib/packageDirectory";
import { getSiteFacts } from "@lib/siteFacts";

// Reuse the count within this server render, including /about and /stats.
export const tickerPackageCount = cache(() => packageCount(connectToDatabase));

/**
 * The ticker's three reads (package count, warehouse heartbeat, release tags), once per render. Each
 * gives up after 3 seconds and becomes null, so this never throws.
 *
 * A page that then holds the thread for seconds must await this first. The deadlines keep running
 * while the thread is held, so answers that have already arrived are thrown away as late.
 */
export const tickerReads = cache(() => Promise.all([tickerPackageCount(), getSiteFacts()]));
