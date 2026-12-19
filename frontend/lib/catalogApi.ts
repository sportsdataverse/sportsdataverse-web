/** The legacy CMS may send a JSON string inside the JSON request body. */
export function parseBody(body: unknown): Record<string, unknown> {
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return {};
    }
  }
  return body !== null && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};
}

/** Keep driver messages and document values out of the public API. */
export function storageFailure(collection: "packages" | "projects", error: unknown) {
  console.error("Catalog operation failed", collection, error instanceof Error ? error.name : "unknown");
  return storageFailureResponse();
}

/** Deadline-bound reads already log their failure in optionalRead. */
export function storageFailureResponse() {
  return Response.json(
    { message: "Database operation failed.", success: false },
    { status: 500 }
  );
}
