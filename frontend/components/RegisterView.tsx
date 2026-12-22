"use client";

import { useEffect } from "react";

/** Fire-and-forget view-counter ping (client island under a server page). */
export default function RegisterView({ slug }: { slug: string }) {
  useEffect(() => {
    // A blocked request must not break reading. Retrying a POST could count twice.
    // The reply is dropped, not left unread: one whose body never ends keeps the page loading.
    void fetch(`/api/views/${slug}`, { method: "POST" })
      .then((r) => r.body?.cancel())
      .catch(() => undefined);
  }, [slug]);
  return null;
}
