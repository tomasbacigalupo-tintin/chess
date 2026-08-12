import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
export function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    const item = db.prepare(`SELECT m.*,g.url,g.played_at,g.opponent_name,g.color FROM mistakes m JOIN games g ON g.id=m.game_id WHERE m.id=?`).get(id);
    return item ? NextResponse.json(item) : NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }
  const rows = db.prepare(`SELECT m.*,g.url,g.played_at,g.opponent_name,g.color FROM mistakes m JOIN games g ON g.id=m.game_id ORDER BY m.eval_loss DESC`).all();
  return NextResponse.json(rows);
}

