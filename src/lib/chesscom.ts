import { db, setSetting } from "@/lib/db";

type ChessPlayer = { username: string; rating?: number; result: string };
type ChessGame = {
  uuid?: string; url: string; pgn: string; end_time: number; time_control?: string;
  time_class?: string; white: ChessPlayer; black: ChessPlayer;
};

const USER_AGENT = "ChessCoach/1.0 (personal local training app; contact: local-user)";
const headers = { "User-Agent": USER_AGENT, Accept: "application/json" };
// Stockfish.js deshabilita global.fetch en Node; retenemos la implementación nativa para el worker.
const nativeFetch = globalThis.fetch.bind(globalThis);

function pgnHeader(pgn: string, name: string) {
  return pgn.match(new RegExp(`^\\[${name} \\\"(.*)\\\"\\]$`, "mi"))?.[1] ?? null;
}

function normalizeResult(playerResult: string, opponentResult: string) {
  if (playerResult === "win") return "win";
  const draws = new Set(["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"]);
  if (draws.has(playerResult) || draws.has(opponentResult)) return "draw";
  return "loss";
}

export async function syncChessCom(username = process.env.CHESS_COM_USERNAME ?? "TomasBacigalupo", onProgress?: (done: number, total: number) => void) {
  const archivesResponse = await nativeFetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`, { headers });
  if (!archivesResponse.ok) throw new Error(`Chess.com archives respondió ${archivesResponse.status}`);
  const { archives } = await archivesResponse.json() as { archives: string[] };
  let processed = 0;
  let imported = 0;

  const insert = db.prepare(`INSERT OR IGNORE INTO games
    (chess_uuid,played_at,url,pgn,color,result,my_rating,opponent_rating,opponent_name,time_control,time_class,eco,opening)
    VALUES (@uuid,@playedAt,@url,@pgn,@color,@result,@myRating,@opponentRating,@opponentName,@timeControl,@timeClass,@eco,@opening)`);
  const enqueue = db.prepare("INSERT OR IGNORE INTO jobs(type,status,game_id) VALUES('analysis','pending',?)");
  const tx = db.transaction((games: ChessGame[]) => {
    for (const game of games) {
      const isWhite = game.white.username.toLowerCase() === username.toLowerCase();
      const me = isWhite ? game.white : game.black;
      const opponent = isWhite ? game.black : game.white;
      const uuid = game.uuid ?? game.url.split("/").filter(Boolean).at(-1) ?? game.url;
      const info = insert.run({
        uuid, playedAt: new Date(game.end_time * 1000).toISOString(), url: game.url, pgn: game.pgn,
        color: isWhite ? "white" : "black", result: normalizeResult(me.result, opponent.result),
        myRating: me.rating ?? null, opponentRating: opponent.rating ?? null, opponentName: opponent.username,
        timeControl: game.time_control ?? null, timeClass: game.time_class ?? null,
        eco: pgnHeader(game.pgn, "ECO"), opening: pgnHeader(game.pgn, "Opening") ?? pgnHeader(game.pgn, "ECOUrl")?.split("/").at(-1)?.replaceAll("-", " ") ?? null,
      });
      if (info.changes) {
        imported += 1;
        enqueue.run(Number(info.lastInsertRowid));
      }
    }
  });

  for (const archive of archives) {
    const response = await nativeFetch(archive, { headers });
    if (!response.ok) throw new Error(`Chess.com ${archive} respondió ${response.status}`);
    const payload = await response.json() as { games: ChessGame[] };
    tx(payload.games);
    processed += 1;
    onProgress?.(processed, archives.length);
  }
  setSetting("username", username);
  setSetting("last_sync_at", new Date().toISOString());
  return { imported, archives: archives.length };
}
