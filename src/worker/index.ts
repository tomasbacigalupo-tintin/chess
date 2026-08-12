import initStockfish from "stockfish";
import { Chess, type PieceSymbol, type Square } from "chess.js";
import { makeFen } from "chessops/fen";
import { parsePgn, startingPosition } from "chessops/pgn";
import { parseSan } from "chessops/san";
import { makeUci } from "chessops/util";
import { db } from "../lib/db";
import { classifyMistake, sanForUci, scoreFromUci, severityForLoss, type EngineEvaluation } from "../lib/analysis";
import { syncChessCom } from "../lib/chesscom";
import { reclassifyStoredMistakes } from "../lib/reclassify";

const depth = Math.max(8, Number(process.env.STOCKFISH_DEPTH ?? 14));
type AnalyzedMove = { from: Square; to: Square; promotion?: PieceSymbol; san: string };

function parseChess960Game(pgn: string) {
  const game = parsePgn(pgn)[0];
  if (!game) throw new Error("PGN Chess960 vacío");
  const position = startingPosition(game.headers).unwrap();
  const positions = [makeFen(position.toSetup())];
  const moves: AnalyzedMove[] = [];
  for (const node of game.moves.mainline()) {
    const move = parseSan(position, node.san);
    if (!move || !("from" in move)) throw new Error(`Jugada Chess960 inválida: ${node.san}`);
    const uci = makeUci(move);
    moves.push({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci[4] as PieceSymbol | undefined, san: node.san });
    position.play(move);
    positions.push(makeFen(position.toSetup()));
  }
  return { moves, positions };
}

async function main() {
const engine = await initStockfish("lite-single");
let active: { resolve: (result: EngineEvaluation) => void; reject: (error: Error) => void; info: string; timer: NodeJS.Timeout } | null = null;

engine.listener = (line) => {
  if (!active) return;
  if (line.startsWith("info ") && line.includes(" score ") && line.includes(" pv ")) active.info = line;
  if (line.startsWith("bestmove ")) {
    const current = active;
    active = null;
    clearTimeout(current.timer);
    const bestMove = line.split(" ")[1];
    const pv = current.info.match(/\spv\s(.+)$/)?.[1].split(" ") ?? [bestMove];
    current.resolve({ cp: scoreFromUci(current.info), bestMove, pv });
  }
};

function evaluate(fen: string): Promise<EngineEvaluation> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { active = null; engine.sendCommand("stop"); reject(new Error("Stockfish excedió 60 segundos")); }, 60000);
    active = { resolve, reject, info: "", timer };
    engine.sendCommand(`position fen ${fen}`);
    engine.sendCommand(`go depth ${depth}`);
  });
}

async function analyzeGame(gameId: number) {
  const game = db.prepare("SELECT * FROM games WHERE id = ?").get(gameId) as { id: number; pgn: string; color: "white" | "black" } | undefined;
  if (!game) return;
  engine.sendCommand(`setoption name UCI_Chess960 value ${game.pgn.includes('[Variant "Chess960"]') ? "true" : "false"}`);
  db.prepare("UPDATE games SET analysis_status='analyzing' WHERE id=?").run(gameId);
  db.prepare("DELETE FROM mistakes WHERE game_id=?").run(gameId);

  let moves: AnalyzedMove[];
  let positions: string[];
  if (game.pgn.includes('[Variant "Chess960"]')) {
    ({ moves, positions } = parseChess960Game(game.pgn));
  } else {
    const parsed = new Chess();
    parsed.loadPgn(game.pgn);
    const history = parsed.history({ verbose: true });
    moves = history.map((move) => ({ from: move.from, to: move.to, promotion: move.promotion, san: move.san }));
    positions = history.length ? [history[0].before, ...history.map((move) => move.after)] : [parsed.fen()];
  }
  const evaluations: EngineEvaluation[] = [];
  for (let index = 0; index < positions.length; index += 1) {
    evaluations.push(await evaluate(positions[index]));
    db.prepare("UPDATE jobs SET progress=?, total=? WHERE type='analysis' AND game_id=?").run(index + 1, positions.length, gameId);
  }

  const insert = db.prepare(`INSERT OR REPLACE INTO mistakes
    (game_id,ply,move_number,fen,played_move,played_san,best_move,best_san,evaluation_before,evaluation_after,eval_loss,severity,category,confidence,heuristic_reason,pv,opponent_reply_move)
    VALUES (@gameId,@ply,@moveNumber,@fen,@playedMove,@playedSan,@bestMove,@bestSan,@before,@after,@loss,@severity,@category,@confidence,@reason,@pv,@opponentReplyMove)`);
  const transaction = db.transaction(() => {
    for (let index = 0; index < moves.length; index += 1) {
      const isMyMove = game.color === "white" ? index % 2 === 0 : index % 2 === 1;
      if (!isMyMove) continue;
      const move = moves[index];
      const before = evaluations[index].cp;
      const after = -evaluations[index + 1].cp;
      const loss = Math.max(0, before - after);
      const severity = severityForLoss(loss, before);
      if (!severity) continue;
      const classification = classifyMistake(
        positions[index], move, evaluations[index].bestMove, evaluations[index].pv.slice(1), index, before,
        evaluations[index + 1].bestMove,
      );
      insert.run({
        gameId, ply: index + 1, moveNumber: Math.floor(index / 2) + 1, fen: positions[index],
        playedMove: `${move.from}${move.to}${move.promotion ?? ""}`, playedSan: move.san,
        bestMove: evaluations[index].bestMove, bestSan: sanForUci(positions[index], evaluations[index].bestMove),
        before, after, loss, severity, category: classification.category, confidence: classification.confidence,
        reason: classification.reason, pv: evaluations[index].pv.join(" "), opponentReplyMove: evaluations[index + 1].bestMove,
      });
    }
  });
  transaction();
  db.prepare("UPDATE games SET analysis_status='completed' WHERE id=?").run(gameId);
}

async function processJob() {
  const job = db.prepare("SELECT * FROM jobs WHERE status='pending' ORDER BY CASE type WHEN 'sync' THEN 0 ELSE 1 END, id LIMIT 1").get() as { id: number; type: string; game_id: number | null } | undefined;
  if (!job) return false;
  db.prepare("UPDATE jobs SET status='analyzing', started_at=CURRENT_TIMESTAMP, error=NULL WHERE id=?").run(job.id);
  try {
    if (job.type === "sync") {
      await syncChessCom(undefined, (done, total) => db.prepare("UPDATE jobs SET progress=?,total=? WHERE id=?").run(done, total, job.id));
    } else if (job.game_id) await analyzeGame(job.game_id);
    db.prepare("UPDATE jobs SET status='completed', completed_at=CURRENT_TIMESTAMP WHERE id=?").run(job.id);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    db.prepare("UPDATE jobs SET status='error', error=?, completed_at=CURRENT_TIMESTAMP WHERE id=?").run(message, job.id);
    if (job.game_id) db.prepare("UPDATE games SET analysis_status='error' WHERE id=?").run(job.game_id);
    console.error(`[worker] job ${job.id}:`, error);
  }
  return true;
}

const analysisVersion = "2";
const storedVersion = (db.prepare("SELECT value FROM settings WHERE key='analysis_version'").get() as { value: string } | undefined)?.value;
if (storedVersion !== analysisVersion) {
  db.transaction(() => {
    db.prepare("DELETE FROM mistakes").run();
    db.prepare("UPDATE games SET analysis_status='pending'").run();
    db.prepare("UPDATE jobs SET status='pending',progress=0,total=0,started_at=NULL,completed_at=NULL,error=NULL WHERE type='analysis'").run();
    db.prepare(`INSERT INTO settings(key,value,updated_at) VALUES('analysis_version',?,CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP`).run(analysisVersion);
  })();
}
db.prepare("UPDATE jobs SET status='pending', started_at=NULL WHERE status='analyzing'").run();
db.prepare(`UPDATE games SET analysis_status='pending' WHERE id IN
  (SELECT game_id FROM jobs WHERE type='analysis' AND status='error' AND error LIKE 'Invalid move:%')`).run();
db.prepare(`UPDATE jobs SET status='pending',progress=0,total=0,started_at=NULL,completed_at=NULL,error=NULL
  WHERE type='analysis' AND status='error' AND error LIKE 'Invalid move:%'`).run();
db.prepare(`UPDATE games SET analysis_status='pending' WHERE id IN
  (SELECT game_id FROM jobs WHERE type='analysis' AND status='error' AND (error LIKE 'Invalid FEN:%' OR error LIKE 'Stockfish excedió%'))`).run();
db.prepare(`UPDATE jobs SET status='pending',progress=0,total=0,started_at=NULL,completed_at=NULL,error=NULL
  WHERE type='analysis' AND status='error' AND (error LIKE 'Invalid FEN:%' OR error LIKE 'Stockfish excedió%')`).run();
db.prepare("INSERT INTO jobs(type,status) SELECT 'sync','pending' WHERE NOT EXISTS (SELECT 1 FROM jobs WHERE type='sync')").run();
try {
  const reclassified = reclassifyStoredMistakes("5");
  if (reclassified) console.log(`[worker] ${reclassified} errores reclasificados con heurísticas v5`);
} catch (error) {
  console.error("[worker] la reclasificación se reintentará en el próximo inicio:", error);
}
console.log(`[worker] listo · Stockfish depth ${depth}`);
while (true) {
  const worked = await processJob();
  await new Promise((resolve) => setTimeout(resolve, worked ? 50 : 2000));
}
}

main().catch((error) => {
  console.error("[worker] error fatal", error);
  process.exitCode = 1;
});
