import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";

type Category = { category:string; count:number };
function categoriesBetween(from: string, to?: string) {
  return db.prepare(`SELECT m.category,COUNT(*) count FROM mistakes m JOIN games g ON g.id=m.game_id
    WHERE g.played_at>=? ${to ? "AND g.played_at<?" : ""} GROUP BY m.category ORDER BY count DESC`).all(...(to ? [from,to] : [from])) as Category[];
}

export function GET() {
  const now = new Date();
  const start = new Date(now); start.setDate(now.getDate() - 7);
  const previous = new Date(start); previous.setDate(start.getDate() - 7);
  const iso = (date: Date) => date.toISOString();
  const games = db.prepare("SELECT * FROM games WHERE played_at>=? ORDER BY played_at").all(iso(start)) as {my_rating:number;result:string}[];
  const categories = categoriesBetween(iso(start));
  const previousCategories = categoriesBetween(iso(previous), iso(start));
  const previousMap = new Map(previousCategories.map((item) => [item.category,item.count]));
  const currentMap = new Map(categories.map((item) => [item.category,item.count]));
  const improved = previousCategories.filter((item) => (currentMap.get(item.category) ?? 0) < item.count).map((item) => item.category);
  const newErrors = categories.filter((item) => !previousMap.has(item.category)).map((item) => item.category);
  const training = db.prepare("SELECT COALESCE(SUM(duration),0) minutes FROM training_sessions WHERE date>=?").get(iso(start).slice(0,10)) as {minutes:number};
  const first = games[0]?.my_rating ?? null, last = games.at(-1)?.my_rating ?? null;
  const worstOpening = db.prepare(`SELECT COALESCE(opening,eco,'Sin datos') opening,COUNT(*) games,SUM(result='win') wins
    FROM games WHERE played_at>=? GROUP BY COALESCE(opening,eco,'Sin datos') HAVING games>=2 ORDER BY 1.0*wins/games ASC LIMIT 1`).get(iso(start));
  return NextResponse.json({ games:games.length, ratingChange:first!==null&&last!==null?last-first:null, minutes:training.minutes,
    winRate:games.length?Math.round(100*games.filter((game) => game.result==="win").length/games.length):null,
    categories, improved, newErrors, worstOpening, priorities:categories.slice(0,3).map((item) => item.category) });
}
