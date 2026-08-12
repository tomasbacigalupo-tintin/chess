import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";
const schema = z.object({ mistakeId: z.number().int(), move: z.string().min(4).max(5) });
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const mistake = db.prepare("SELECT best_move FROM mistakes WHERE id=?").get(parsed.data.mistakeId) as { best_move: string } | undefined;
  if (!mistake) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const correct = mistake.best_move === parsed.data.move;
  db.prepare("INSERT INTO exercise_attempts(mistake_id,correct,attempted_move) VALUES(?,?,?)").run(parsed.data.mistakeId, correct ? 1 : 0, parsed.data.move);
  return NextResponse.json({ correct });
}
