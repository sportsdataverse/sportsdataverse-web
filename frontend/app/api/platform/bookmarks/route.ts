import { NextResponse } from "next/server";
import { z } from "zod";
import { UnverifiedBookmarkOwner } from "@lib/neon/bookmarkLinks";
import { requireMemberApp } from "@lib/platform/auth";
import { deleteBookmark, insertBookmark, listBookmarks } from "@lib/platform/bookmarks";
import { bookmarkSchema } from "@lib/platform/schemas";

/**
 * Saved Explore queries, scoped to the signed-in member.
 * GET -> own bookmarks | POST -> save one | DELETE ?id= -> remove own.
 */

async function bookmarkMember(mode?: "refresh") {
  const { session, deny } = await requireMemberApp(mode);
  if (deny) return { deny };
  if (!session.login) return { deny: NextResponse.json({ success: false }, { status: 401 }) };
  // The synthetic roster must verify BOTH fields. Never derive the stable
  // subject from a mutable login or any identifier supplied by a request.
  return {
    actor: {
      login: session.login,
      subject: session.provider === "github" ? session.user?.id : undefined,
      // Only the signed synthetic session carries this value. Never read
      // it from the request or look up a replacement for a stale cookie.
      generation: "bookmarkGeneration" in session ? session.bookmarkGeneration : undefined,
    },
    deny: null,
  };
}

function failure(error: unknown) {
  if (error instanceof UnverifiedBookmarkOwner) {
    return NextResponse.json({ message: "Access denied", success: false }, { status: 403 });
  }
  return NextResponse.json({ message: "Database error", success: false }, { status: 500 });
}

function privateResponse(response: NextResponse) {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function GET() {
  const { actor, deny } = await bookmarkMember();
  if (deny) return privateResponse(deny);
  try {
    const message = await listBookmarks(actor);
    // The transaction no longer holds the enrollment lock. Recheck the
    // signed trial session before releasing any rows from that enrollment.
    if (actor.generation !== undefined) {
      const current = await bookmarkMember("refresh");
      if (current.deny) return privateResponse(current.deny);
      if (current.actor.subject !== actor.subject || current.actor.login !== actor.login ||
          current.actor.generation !== actor.generation) throw new UnverifiedBookmarkOwner();
    }
    return privateResponse(NextResponse.json({ message, success: true }));
  } catch (error) {
    return privateResponse(failure(error));
  }
}

export async function POST(req: Request) {
  const { actor, deny } = await bookmarkMember();
  if (deny) return deny;
  try {
    const parsed = bookmarkSchema.safeParse((await req.json().catch(() => ({}))) ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Validation failed",
          errors: z.flattenError(parsed.error),
          success: false,
        },
        { status: 400 }
      );
    }
    const id = await insertBookmark(parsed.data, actor);
    return NextResponse.json({ message: "Saved", id, success: true }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(req: Request) {
  const { actor, deny } = await bookmarkMember();
  if (deny) return deny;
  try {
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const deleted = await deleteBookmark(id, actor);
    if (!deleted) {
      return NextResponse.json({ message: "Not found", success: false }, { status: 404 });
    }
    return NextResponse.json({ message: "Deleted", success: true });
  } catch (error) {
    return failure(error);
  }
}
