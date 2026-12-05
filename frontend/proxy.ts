import { NextResponse, type NextRequest } from "next/server";
import { originAllowed, requestHost } from "@lib/originCheck";

/** Refuses cross-origin writes to the API (see lib/originCheck.ts). */
export function proxy(req: NextRequest) {
  if (!originAllowed(req.method, req.headers.get("origin"), requestHost(req.headers))) {
    return NextResponse.json({ success: false, message: "Cross-origin request refused." }, { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  // every API route except next-auth's, which has its own CSRF token
  matcher: ["/api/((?!auth/).*)"],
};
