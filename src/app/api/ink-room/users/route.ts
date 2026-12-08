import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getInkRoomSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  await db.ensureHydrated();
  const auth = await getInkRoomSession();
  if (!auth.isAuthenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const users = db.getUsers();
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  await db.ensureHydrated();
  const auth = await getInkRoomSession();
  if (!auth.isAuthenticated || auth.user?.role !== "Owner") {
    return NextResponse.json({ error: "Forbidden: Owner only" }, { status: 403 });
  }

  try {
    const { email, name, role } = await req.json();
    if (!email || !name) {
      return NextResponse.json({ error: "Name and email are required" }, { status: 400 });
    }

    const newUser = await db.addUserAsync(email, name, role || "Contributor");
    return NextResponse.json({ user: newUser });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to add user" }, { status: 500 });
  }
}
