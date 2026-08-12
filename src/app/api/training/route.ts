import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { z } from "zod";
const schema = z.object({ date: z.string().min(8), type: z.enum(["tácticas","partidas","análisis","finales","estrategia","aperturas"]), duration: z.coerce.number().int().positive().max(1440), notes: z.string().max(2000).optional() });
export function GET() { return NextResponse.json(db.prepare("SELECT * FROM training_sessions ORDER BY date DESC,id DESC").all()); }
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const { date,type,duration,notes } = parsed.data;
  const result = db.prepare("INSERT INTO training_sessions(date,type,duration,notes) VALUES(?,?,?,?)").run(date,type,duration,notes ?? null);
  return NextResponse.json({ id: Number(result.lastInsertRowid) }, { status: 201 });
}

