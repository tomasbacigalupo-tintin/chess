import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export async function POST() {
  const active = db.prepare("SELECT id,status FROM jobs WHERE type='sync' AND status IN ('pending','analyzing') ORDER BY id DESC LIMIT 1").get();
  if (active) return NextResponse.json(active);
  const result = db.prepare("INSERT INTO jobs(type,status) VALUES('sync','pending')").run();
  return NextResponse.json({ id: Number(result.lastInsertRowid), status: "pending" }, { status: 202 });
}

