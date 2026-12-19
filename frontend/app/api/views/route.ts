import { NextResponse } from "next/server";

export async function GET() {
  // Imported lazily so the module-scope Supabase client in @lib/supabase is
  // only created at request time, never during `next build` page-data collection.
  const { getAllViews } = await import("@lib/supabase");
  const counts = await getAllViews().catch(() => null);
  if (!counts) return NextResponse.json({ message: "View counts unavailable." }, { status: 503 });
  return NextResponse.json(counts);
}
