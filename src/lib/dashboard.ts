import { db, getSetting } from "@/lib/db";
import { getStrengths } from "@/lib/strengths";

export function getDashboard() {
  const summary = db.prepare(`SELECT COUNT(*) games,
    SUM(result='win') wins, SUM(result='draw') draws, SUM(result='loss') losses,
    SUM(color='white') white_games, SUM(color='black') black_games,
    MIN(my_rating) initial_rating
    FROM games`).get() as Record<string, number | null>;
  const latest = db.prepare("SELECT my_rating FROM games WHERE my_rating IS NOT NULL ORDER BY played_at DESC LIMIT 1").get() as { my_rating: number } | undefined;
  const errors = db.prepare(`SELECT category, COUNT(*) count,
    ROUND(AVG(CASE WHEN ABS(eval_loss) < 90000 THEN eval_loss END)) avg_loss,
    SUM(ABS(eval_loss) >= 90000) mate_count,
    COUNT(DISTINCT game_id) affected FROM mistakes GROUP BY category ORDER BY count DESC`).all();
  const openings = db.prepare(`SELECT COALESCE(opening,eco,'Sin datos') opening, COUNT(*) games,
    ROUND(100.0*SUM(result='win')/COUNT(*),1) win_rate FROM games GROUP BY COALESCE(opening,eco,'Sin datos') ORDER BY games DESC LIMIT 6`).all();
  const rhythms = db.prepare(`SELECT COALESCE(time_class,'unknown') rhythm, COUNT(*) games,
    ROUND(100.0*SUM(result='win')/COUNT(*),1) win_rate FROM games GROUP BY time_class ORDER BY games DESC`).all();
  const rating = db.prepare(`SELECT substr(played_at,1,10) date, ROUND(AVG(my_rating)) rating
    FROM games WHERE my_rating IS NOT NULL GROUP BY substr(played_at,1,10) ORDER BY date`).all();
  const training = db.prepare("SELECT COALESCE(SUM(duration),0) minutes, COUNT(DISTINCT date) days FROM training_sessions").get() as {minutes:number;days:number};
  const trained = new Set((db.prepare("SELECT DISTINCT date FROM training_sessions").all() as {date:string}[]).map((row) => row.date));
  let streak = 0;
  const cursor = new Date();
  if (!trained.has(cursor.toISOString().slice(0,10))) cursor.setDate(cursor.getDate() - 1);
  while (trained.has(cursor.toISOString().slice(0,10))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
  const queue = db.prepare(`SELECT
    SUM(status='completed' AND type='analysis') completed,
    SUM(type='analysis') total,
    SUM(status='analyzing' AND type='analysis') analyzing,
    SUM(status='error' AND type='analysis') errors FROM jobs`).get();
  const activeSync = db.prepare("SELECT progress,total,status,error FROM jobs WHERE type='sync' ORDER BY id DESC LIMIT 1").get();
  const strengths = getStrengths().items.slice(0, 3);
  return { summary, currentRating: latest?.my_rating ?? null, errors, openings, rhythms, rating, strengths, training: {...training,streak}, queue, activeSync,
    username: getSetting("username") ?? process.env.CHESS_COM_USERNAME ?? "TomasBacigalupo", lastSync: getSetting("last_sync_at") ?? null };
}
