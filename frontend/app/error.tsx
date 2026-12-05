"use client";

import { captureClientError } from "@lib/sentryClient";
import { useEffect } from "react";
import PageHeader from "@components/site/PageHeader";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // A digest means the error came from the server, where onRequestError
    // (instrumentation.ts) already captured it with the real stack.
    if (!error.digest) captureClientError(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="font-mono text-sm text-status-failed">error</p>
      <PageHeader compact title="Something went wrong" />
      {error.digest ? (
        <p className="font-mono text-xs text-muted-foreground">
          digest: {error.digest}
        </p>
      ) : null}
      <button
        onClick={reset}
        className="mt-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Try again
      </button>
    </main>
  );
}
