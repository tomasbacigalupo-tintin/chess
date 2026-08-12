import { NextResponse } from "next/server";
import { getStrengths } from "@/lib/strengths";

export const dynamic = "force-dynamic";
export function GET() {
  return NextResponse.json(getStrengths());
}
