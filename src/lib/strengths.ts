import { db } from "@/lib/db";

export type Strength = {
  id: string;
  title: string;
  metric: string;
  summary: string;
  evidence: string;
  source: "Chess.com" | "Stockfish" | "Entrenamiento";
  confidence: "alta" | "media" | "exploratoria";
};

type Game = {
  id: number;
  played_at: string;
  result: "win" | "draw" | "loss";
  color: "white" | "black";
  time_class: string | null;
  opening: string | null;
  analysis_status: string;
};

type Mistake = { game_id: number; category: string; severity: string };
type Segment = { name: string; games: number; wins: number; draws: number; scoreRate: number };

function confidenceForSample(sample: number): Strength["confidence"] {
  if (sample >= 50) return "alta";
  if (sample >= 20) return "media";
  return "exploratoria";
}

function scoreRate(games: Game[]) {
  if (!games.length) return 0;
  const points = games.reduce((sum, game) => sum + (game.result === "win" ? 1 : game.result === "draw" ? 0.5 : 0), 0);
  return Math.round(1000 * points / games.length) / 10;
}

function segments(games: Game[], value: (game: Game) => string, minimum: number): Segment[] {
  const grouped = new Map<string, Game[]>();
  for (const game of games) {
    const key = value(game);
    if (!key || key === "Sin datos") continue;
    grouped.set(key, [...(grouped.get(key) ?? []), game]);
  }
  return [...grouped].filter(([, items]) => items.length >= minimum).map(([name, items]) => ({
    name,
    games: items.length,
    wins: items.filter((game) => game.result === "win").length,
    draws: items.filter((game) => game.result === "draw").length,
    scoreRate: scoreRate(items),
  })).sort((a, b) => b.scoreRate - a.scoreRate || b.games - a.games);
}

function improvementStrength(analyzed: Game[], mistakes: Mistake[]): Strength | null {
  const recent = analyzed.slice(0, 100);
  const previous = analyzed.slice(100, 200);
  if (recent.length < 30 || previous.length < 30) return null;
  const recentIds = new Set(recent.map((game) => game.id));
  const previousIds = new Set(previous.map((game) => game.id));
  const current = new Map<string, number>();
  const prior = new Map<string, number>();
  for (const mistake of mistakes) {
    if (recentIds.has(mistake.game_id)) current.set(mistake.category, (current.get(mistake.category) ?? 0) + 1);
    if (previousIds.has(mistake.game_id)) prior.set(mistake.category, (prior.get(mistake.category) ?? 0) + 1);
  }
  const candidates = [...prior].map(([category, count]) => {
    const before = count / previous.length;
    const now = (current.get(category) ?? 0) / recent.length;
    return { category, before, now, reduction: before - now, priorCount: count };
  }).filter((item) => item.priorCount >= 10 && item.reduction > 0.05).sort((a, b) => b.reduction - a.reduction);
  const best = candidates[0];
  if (!best) return null;
  const percentage = Math.round(100 * (best.before - best.now) / best.before);
  return {
    id: "improvement",
    title: `Mejora en ${best.category}`,
    metric: `−${percentage}%`,
    summary: `La frecuencia bajó de ${best.before.toFixed(2)} a ${best.now.toFixed(2)} ocurrencias por partida.`,
    evidence: `Últimas ${recent.length} partidas analizadas contra las ${previous.length} anteriores.`,
    source: "Stockfish",
    confidence: "alta",
  };
}

export function getStrengths() {
  const games = db.prepare(`SELECT id,played_at,result,color,time_class,
    COALESCE(opening,eco,'Sin datos') opening,analysis_status FROM games ORDER BY played_at DESC`).all() as Game[];
  const mistakes = db.prepare("SELECT game_id,category,severity FROM mistakes").all() as Mistake[];
  const analyzed = games.filter((game) => game.analysis_status === "completed");
  const mistakesByGame = new Map<number, Mistake[]>();
  for (const mistake of mistakes) mistakesByGame.set(mistake.game_id, [...(mistakesByGame.get(mistake.game_id) ?? []), mistake]);

  const overallScore = scoreRate(games);
  const openingSegments = segments(games, (game) => game.opening ?? "Sin datos", 10).slice(0, 8);
  const rhythmSegments = segments(games, (game) => game.time_class ?? "Sin datos", 15);
  const colorSegments = segments(games, (game) => game.color === "white" ? "Blancas" : "Negras", 15);
  const cleanGames = analyzed.filter((game) => (mistakesByGame.get(game.id) ?? []).length === 0).length;
  const blunderFree = analyzed.filter((game) => !(mistakesByGame.get(game.id) ?? []).some((mistake) => mistake.severity === "blunder")).length;
  const cleanRate = analyzed.length ? Math.round(1000 * cleanGames / analyzed.length) / 10 : 0;
  const blunderFreeRate = analyzed.length ? Math.round(1000 * blunderFree / analyzed.length) / 10 : 0;
  const attempts = db.prepare("SELECT COUNT(*) total, SUM(correct) correct FROM exercise_attempts").get() as { total: number; correct: number | null };

  const items: Strength[] = [];
  const bestOpening = openingSegments[0];
  if (bestOpening) items.push({
    id: "opening",
    title: "Apertura más efectiva",
    metric: `${bestOpening.scoreRate}%`,
    summary: `${bestOpening.name}: ${bestOpening.wins} victorias y ${bestOpening.draws} tablas en ${bestOpening.games} partidas.`,
    evidence: `Puntuación ajedrecística (victoria 1, tabla ½), frente a ${overallScore}% global.`,
    source: "Chess.com",
    confidence: confidenceForSample(bestOpening.games),
  });
  const bestRhythm = rhythmSegments[0];
  if (bestRhythm) items.push({
    id: "rhythm",
    title: "Ritmo con mejor rendimiento",
    metric: `${bestRhythm.scoreRate}%`,
    summary: `Tu mejor puntuación aparece en ${bestRhythm.name}, sobre ${bestRhythm.games} partidas.`,
    evidence: `${bestRhythm.wins} victorias y ${bestRhythm.draws} tablas; promedio global ${overallScore}%.`,
    source: "Chess.com",
    confidence: confidenceForSample(bestRhythm.games),
  });
  const bestColor = colorSegments[0];
  if (bestColor) items.push({
    id: "color",
    title: `Mejor rendimiento con ${bestColor.name.toLowerCase()}`,
    metric: `${bestColor.scoreRate}%`,
    summary: `${bestColor.wins} victorias y ${bestColor.draws} tablas en ${bestColor.games} partidas.`,
    evidence: `El otro color registra ${colorSegments[1]?.scoreRate ?? "—"}% de puntuación.`,
    source: "Chess.com",
    confidence: confidenceForSample(bestColor.games),
  });
  if (analyzed.length && blunderFreeRate >= 50) items.push({
    id: "blunder-control",
    title: "Partidas sin blunders",
    metric: `${blunderFreeRate}%`,
    summary: `${blunderFree} de ${analyzed.length} partidas analizadas no contienen pérdidas de 2,5 peones o más.`,
    evidence: "Umbral objetivo aplicado a tus jugadas por Stockfish; no es una comparación con otros jugadores.",
    source: "Stockfish",
    confidence: confidenceForSample(analyzed.length),
  });
  const improvement = improvementStrength(analyzed, mistakes);
  if (improvement) items.push(improvement);
  if (attempts.total >= 5) {
    const accuracy = Math.round(1000 * (attempts.correct ?? 0) / attempts.total) / 10;
    items.push({
      id: "exercises",
      title: "Resolución de tus posiciones",
      metric: `${accuracy}%`,
      summary: `${attempts.correct ?? 0} respuestas correctas en ${attempts.total} intentos.`,
      evidence: "Ejercicios generados exclusivamente desde posiciones de tus partidas.",
      source: "Entrenamiento",
      confidence: confidenceForSample(attempts.total),
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    scope: "Fortalezas relativas a tu propio historial; no comparan tu nivel con una población externa.",
    overview: { games: games.length, analyzedGames: analyzed.length, overallScore, cleanGames, cleanRate, blunderFree, blunderFreeRate, attempts: attempts.total },
    items,
    segments: { openings: openingSegments, rhythms: rhythmSegments, colors: colorSegments },
  };
}
