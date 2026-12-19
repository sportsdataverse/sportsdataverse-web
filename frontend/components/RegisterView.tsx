"use client";

import { useEffect } from "react";

/** Fire-and-forget view-counter ping (client island under a server page). */
export default function RegisterView({ slug }: { slug: string }) {
  useEffect(() => {
    // A blocked request must not break reading. Retrying a POST could count twice.
    void fetch(`/api/views/${slug}`, { method: "POST" }).catch(() => undefined);
  }, [slug]);
  return null;
}
