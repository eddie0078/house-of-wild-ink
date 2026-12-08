import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getInkRoomSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  await db.ensureHydrated();
  const auth = await getInkRoomSession();
  if (!auth.isAuthenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const status = db.getStorageStatus();
  return NextResponse.json(status);
}

export async function POST(req: NextRequest) {
  await db.ensureHydrated();
  const auth = await getInkRoomSession();
  if (!auth.isAuthenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Force sync and hydration test
    await db.ensureHydrated(true);
    await db.persistAsync();
    const status = db.getStorageStatus();
    return NextResponse.json({
      success: true,
      message: status.connected
        ? "Successfully synced and verified cloud persistence with Upstash Redis."
        : "Local database verified. (Upstash Redis environment variables not yet detected).",
      status,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to sync to cloud storage" },
      { status: 500 }
    );
  }
}
