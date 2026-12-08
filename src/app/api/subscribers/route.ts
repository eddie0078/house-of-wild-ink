import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getInkRoomSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  await db.ensureHydrated();
  const auth = await getInkRoomSession();
  if (!auth.isAuthenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const subscribers = db.getSubscribers().filter((s) => s.is_active);
  return NextResponse.json({ subscribers });
}
