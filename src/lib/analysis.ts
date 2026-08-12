import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

export type EngineEvaluation = { cp: number; bestMove: string; pv: string[] };
export type PlayedMove = Pick<Move, "from" | "to" | "promotion">;
export type MistakeCategory = {
  category: string;
  confidence: number;
  reason: string;
};

const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

function chessFromFen(fen: string) {
  return new Chess(fen, { skipValidation: true });
}

export function scoreFromUci(line: string) {
  const mate = line.match(/ score mate (-?\d+)/)?.[1];
  if (mate) return Math.sign(Number(mate)) * (100000 - Math.min(Math.abs(Number(mate)), 999) * 100);
  return Number(line.match(/ score cp (-?\d+)/)?.[1] ?? 0);
}

export function severityForLoss(loss: number, before: number) {
  const adjusted = Math.min(loss, Math.max(0, before + 900));
  if (adjusted >= 250) return "blunder";
  if (adjusted >= 120) return "error";
  if (adjusted >= 60) return "imprecisión";
  return null;
}

function uciToMove(chess: Chess, uci: string): Move | null {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
}

export function sanForUci(fen: string, uci: string) {
  return uciToMove(chessFromFen(fen), uci)?.san ?? uci;
}

function attackedValuablePieces(board: Chess, from: Square, color: Color) {
  const targets: { square: Square; type: PieceSymbol; value: number }[] = [];
  for (const row of board.board()) {
    for (const item of row) {
      if (!item || item.color === color || PIECE_VALUE[item.type] < 3) continue;
      if (board.attackers(item.square, color).includes(from)) {
        targets.push({ square: item.square, type: item.type, value: PIECE_VALUE[item.type] });
      }
    }
  }
  return targets;
}

function createsFork(fen: string, bestUci: string) {
  const board = chessFromFen(fen);
  const best = uciToMove(board, bestUci);
  if (!best) return false;
  const targets = attackedValuablePieces(board, best.to, best.color);
  return targets.length >= 2 && (targets.some((target) => target.type === "k") || targets.reduce((sum, target) => sum + target.value, 0) >= 8);
}

function createsDiscoveredAttack(fen: string, bestUci: string) {
  const before = chessFromFen(fen);
  const color = before.turn();
  const previouslyAttacked = new Set<string>();
  for (const row of before.board()) {
    for (const item of row) {
      if (!item || item.color === color || PIECE_VALUE[item.type] < 3) continue;
      for (const attacker of before.attackers(item.square, color)) previouslyAttacked.add(`${attacker}:${item.square}`);
    }
  }
  const after = chessFromFen(fen);
  const best = uciToMove(after, bestUci);
  if (!best) return false;
  for (const row of after.board()) {
    for (const item of row) {
      if (!item || item.color === color || PIECE_VALUE[item.type] < 3) continue;
      for (const attacker of after.attackers(item.square, color)) {
        if (attacker !== best.to && !previouslyAttacked.has(`${attacker}:${item.square}`)) return true;
      }
    }
  }
  return false;
}

function mostForcingReply(board: Chess): Move | null {
  const moves = board.moves({ verbose: true });
  let result: Move | null = null;
  let bestScore = 0;
  for (const move of moves) {
    const score = (move.san.includes("#") ? 1000 : move.san.includes("+") ? 40 : 0)
      + (move.captured ? PIECE_VALUE[move.captured] * 10 - PIECE_VALUE[move.piece] : 0);
    if (score > bestScore) {
      result = move;
      bestScore = score;
    }
  }
  return result;
}

function positionPhase(board: Chess) {
  const pieces = board.board().flat().filter((piece) => piece !== null);
  const queens = pieces.filter((piece) => piece.type === "q").length;
  const nonPawnMaterial = pieces.reduce((sum, piece) => sum + (piece.type === "p" || piece.type === "k" ? 0 : PIECE_VALUE[piece.type]), 0);
  return queens === 0 || pieces.length <= 12 || nonPawnMaterial <= 14 ? "endgame" : "middlegame";
}

function pvHasForcingMove(fen: string, bestUci: string, bestPv: string[]) {
  const line = chessFromFen(fen);
  const moves = [bestUci, ...bestPv].slice(0, 5);
  for (const uci of moves) {
    const move = uciToMove(line, uci);
    if (!move) break;
    if (move.isCapture() || move.san.includes("+") || move.isPromotion()) return true;
  }
  return false;
}

/**
 * Stockfish decides whether the move is an error. This function only names the
 * most defensible training pattern using reproducible board features.
 */
export function classifyMistake(
  fen: string,
  played: PlayedMove,
  bestUci: string,
  bestPv: string[],
  ply: number,
  before: number,
  opponentReplyUci?: string,
): MistakeCategory {
  const actualBoard = chessFromFen(fen);
  let actual: Move;
  try {
    actual = actualBoard.move({ from: played.from, to: played.to, promotion: played.promotion });
  } catch {
    const variantBest = uciToMove(chessFromFen(fen), bestUci);
    if (variantBest?.isCapture() || variantBest?.san.includes("+") || variantBest?.isPromotion()) {
      return { category: "táctica no vista", confidence: 0.76, reason: "En esta posición de variante, Stockfish prefería una captura, jaque o promoción forzante." };
    }
    return { category: "Sin clasificar", confidence: 0, reason: "La notación de esta variante no puede reconstruirse con las reglas estándar." };
  }
  const exactReply = opponentReplyUci ? uciToMove(actualBoard, opponentReplyUci) : null;
  const reply = exactReply ?? mostForcingReply(actualBoard);
  const best = uciToMove(chessFromFen(fen), bestUci);

  if (before > 90000 || best?.san.includes("#")) {
    return { category: "mate no visto", confidence: 0.99, reason: "Stockfish mostraba un mate forzado antes de la jugada." };
  }
  if (reply?.san.includes("#")) {
    return { category: "amenaza rival ignorada", confidence: exactReply ? 0.98 : 0.8, reason: "La jugada permitió una continuación de mate inmediata." };
  }
  if (reply?.captured && reply.to === actual.to) {
    return exactReply
      ? { category: "pieza colgada", confidence: 0.96, reason: "Stockfish responde capturando inmediatamente la pieza que acababas de mover." }
      : { category: "pieza colgada", confidence: 0.74, reason: "La pieza recién movida queda expuesta a una captura materialmente forzante." };
  }
  if (createsFork(fen, bestUci)) {
    return { category: "fork", confidence: 0.9, reason: "La mejor jugada crea un ataque doble contra al menos dos piezas valiosas." };
  }
  if (createsDiscoveredAttack(fen, bestUci)) {
    return { category: "ataque descubierto", confidence: 0.84, reason: "La mejor jugada despeja el ataque de otra pieza contra un objetivo valioso." };
  }
  if (actual.isCapture() && reply?.isCapture()) {
    return { category: "simplificación incorrecta", confidence: exactReply ? 0.82 : 0.68, reason: "La secuencia de capturas elegida empeora objetivamente la posición frente a la alternativa de Stockfish." };
  }
  if (best?.isCapture() || best?.san.includes("+") || best?.isPromotion()) {
    return { category: "táctica no vista", confidence: 0.82, reason: "La mejor jugada era una continuación forzante: captura, jaque o promoción." };
  }
  if (exactReply && (reply?.isCapture() || reply?.san.includes("+"))) {
    return { category: "amenaza rival ignorada", confidence: 0.84, reason: "Según Stockfish, la respuesta más fuerte del rival es una captura o un jaque forzante." };
  }
  if (positionPhase(chessFromFen(fen)) === "endgame") {
    return { category: "error de final", confidence: 0.78, reason: "La pérdida ocurre en una posición sin damas o con poco material restante." };
  }
  if (ply < 16 && best && !actual.isCapture() && !best.isCapture()) {
    return { category: "error de apertura", confidence: 0.68, reason: "Es una decisión no táctica dentro de las primeras ocho jugadas." };
  }
  if (actual.isCapture() || actual.san.includes("+") || pvHasForcingMove(fen, bestUci, bestPv)) {
    return { category: "error de cálculo", confidence: 0.65, reason: "La jugada pertenece a una secuencia concreta, pero la evaluación muestra que el cálculo falla." };
  }
  if (best && !actual.isCapture() && !best.isCapture() && !actual.san.includes("+") && !best.san.includes("+")) {
    return { category: "error estratégico", confidence: 0.62, reason: "La pérdida proviene de elegir un plan tranquilo inferior, sin una táctica forzante inmediata." };
  }
  return { category: "Sin clasificar", confidence: 0, reason: "La evidencia guardada no permite asignar un patrón con confianza suficiente." };
}
