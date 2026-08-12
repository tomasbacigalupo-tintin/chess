import type { PieceSymbol, Square } from "chess.js";
import { classifyMistake } from "./analysis";
import { db } from "./db";

type StoredMistake = {
  id: number;
  fen: string;
  played_move: string;
  best_move: string;
  pv: string | null;
  ply: number;
  evaluation_before: number;
  opponent_reply_move: string | null;
};

export function reclassifyStoredMistakes(version: string) {
  const stored = db.prepare("SELECT value FROM settings WHERE key='classifier_version'").get() as { value: string } | undefined;
  if (stored?.value === version) return 0;

  const rows = db.prepare("SELECT id,fen,played_move,best_move,pv,ply,evaluation_before,opponent_reply_move FROM mistakes").all() as StoredMistake[];
  const update = db.prepare("UPDATE mistakes SET category=?,confidence=?,heuristic_reason=? WHERE id=?");
  const run = db.transaction(() => {
    let changed = 0;
    for (const row of rows) {
      const played = {
        from: row.played_move.slice(0, 2) as Square,
        to: row.played_move.slice(2, 4) as Square,
        promotion: row.played_move[4] as PieceSymbol | undefined,
      };
      const pv = row.pv?.split(" ").filter(Boolean) ?? [];
      const classification = classifyMistake(
        row.fen,
        played,
        row.best_move,
        pv[0] === row.best_move ? pv.slice(1) : pv,
        row.ply - 1,
        row.evaluation_before,
        row.opponent_reply_move ?? undefined,
      );
      update.run(classification.category, classification.confidence, classification.reason, row.id);
      changed += 1;
    }
    db.prepare(`INSERT INTO settings(key,value,updated_at) VALUES('classifier_version',?,CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP`).run(version);
    return changed;
  });
  return run();
}
