"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Award, Clock3, RefreshCw, Swords, Target, Trophy, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { RatingChart } from "@/components/rating-chart";

type Dashboard = {
  username: string;
  currentRating: number | null;
  summary: Record<string, number>;
  errors: { category: string; count: number; avg_loss: number | null; affected: number }[];
  strengths: { id: string; title: string; metric: string; summary: string; source: string; confidence: string }[];
  openings: { opening: string; games: number; win_rate: number }[];
  rhythms: { rhythm: string; games: number; win_rate: number }[];
  rating: { date: string; rating: number }[];
  training: { minutes: number; days: number; streak: number };
  queue: { completed: number; total: number; analyzing: number; errors: number };
  activeSync?: { status: string; progress: number; total: number; error?: string };
};

const routine = ["Partida o descanso", "Tácticas + errores", "Partida", "Análisis + tácticas", "Partida", "Análisis + finales", "Tácticas + estrategia"];

export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [syncing, setSyncing] = useState(false);
  const load = useCallback(() => fetch("/api/dashboard", { cache: "no-store" }).then((response) => response.json()).then(setData), []);
  useEffect(() => {
    load();
    const timer = window.setInterval(load, 3000);
    return () => window.clearInterval(timer);
  }, [load]);
  const sync = async () => {
    setSyncing(true);
    await fetch("/api/sync", { method: "POST" });
    await load();
    setSyncing(false);
  };
  const games = data?.summary.games ?? 0;
  const wins = data?.summary.wins ?? 0;
  const today = routine[new Date().getDay()];
  const priority = useMemo(() => data?.errors.slice(0, 3) ?? [], [data]);

  return <div className="mx-auto max-w-7xl space-y-7">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="mb-1 text-sm font-medium text-primary">{data?.username ?? "TomasBacigalupo"}</p><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Tu ajedrez, sin excusas</h1><p className="mt-2 text-muted-foreground">Encontrá el patrón detrás de cada punto que perdés.</p></div>
      <Button onClick={sync} disabled={syncing || data?.activeSync?.status === "analyzing"}><RefreshCw className={syncing ? "animate-spin" : ""}/>Sincronizar Chess.com</Button>
    </header>

    {data && data.queue.total > 0 && data.queue.completed < data.queue.total ? <Card className="border-primary/30 bg-primary/5"><CardContent className="pt-6"><div className="mb-3 flex items-center justify-between gap-4"><div><p className="font-medium">Analizando historial: {data.queue.completed} / {data.queue.total} partidas</p><p className="text-sm text-muted-foreground">Podés usar toda la aplicación mientras Stockfish trabaja.</p></div><Badge variant="secondary">En segundo plano</Badge></div><Progress value={100 * data.queue.completed / Math.max(1, data.queue.total)}/></CardContent></Card> : null}

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{([
      ["Elo actual", data?.currentRating ?? "—", Trophy, data?.summary.initial_rating ? `Inicial ${data.summary.initial_rating}` : "Desde Chess.com"],
      ["Win rate", games ? `${Math.round(100 * wins / games)}%` : "—", ArrowUpRight, `${wins} victorias`],
      ["Partidas", games, Swords, `${data?.summary.white_games ?? 0} blancas · ${data?.summary.black_games ?? 0} negras`],
      ["Entrenamiento", `${data?.training.minutes ?? 0} min`, Clock3, `${data?.training.days ?? 0} días · racha ${data?.training.streak ?? 0}`],
    ] as [string, string | number, LucideIcon, string][]).map(([label, value, Icon, sub]) => <Card key={label}><CardContent className="pt-6"><div className="mb-4 flex items-center justify-between text-sm text-muted-foreground"><span>{label}</span><Icon className="size-4 text-primary"/></div><div className="metric-number">{value}</div><p className="mt-1 text-xs text-muted-foreground">{sub}</p></CardContent></Card>)}</section>

    <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <Card><CardHeader><CardTitle>Evolución de Elo</CardTitle><CardDescription>Datos obtenidos directamente de Chess.com</CardDescription></CardHeader><CardContent><RatingChart data={data?.rating ?? []}/></CardContent></Card>
      <Card className="bg-foreground text-background"><CardHeader><CardDescription className="text-background/60">Entrenamiento recomendado para hoy</CardDescription><CardTitle className="text-2xl">{today}</CardTitle></CardHeader><CardContent><div className="mb-5 flex items-center gap-3"><span className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground"><Clock3/></span><div><p className="font-medium">Rutina de 30 minutos</p><p className="text-sm text-background/60">Tu objetivo diario</p></div></div><Button asChild variant="secondary" className="w-full"><a href="/entrenamiento">Empezar entrenamiento</a></Button></CardContent></Card>
    </section>

    <Card className="border-primary/25"><CardHeader><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><CardTitle className="flex items-center gap-2"><Award className="size-5 text-primary"/> Tus fortalezas</CardTitle><CardDescription>Lo que ya funciona, respaldado por tu historial y Stockfish</CardDescription></div><Button asChild size="sm" variant="outline"><a href="/fortalezas">Ver análisis completo</a></Button></div></CardHeader><CardContent className="grid gap-3 md:grid-cols-3">{(data?.strengths ?? []).map((strength) => <div key={strength.id} className="rounded-xl bg-muted/55 p-4"><p className="text-sm font-medium">{strength.title}</p><p className="my-2 font-mono text-2xl font-semibold text-primary">{strength.metric}</p><p className="text-xs leading-relaxed text-muted-foreground">{strength.summary}</p><p className="mt-3 text-[11px] uppercase tracking-wide text-muted-foreground">{strength.source} · evidencia {strength.confidence}</p></div>)}</CardContent></Card>

    <section className="grid gap-6 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Qué deberías entrenar</CardTitle><CardDescription>Prioridades basadas en evaluaciones Stockfish y heurísticas explícitas</CardDescription></CardHeader><CardContent className="space-y-4">{priority.length ? priority.map((error, index) => <div key={error.category} className="flex gap-4 rounded-xl bg-muted/55 p-4"><span className="font-mono text-2xl text-primary">0{index + 1}</span><div><p className="font-medium">{error.category}</p><p className="text-sm text-muted-foreground">Detectado {error.count} veces en {error.affected} partidas · pérdida media {error.avg_loss === null ? "—" : (error.avg_loss / 100).toFixed(1)} peones.</p></div></div>) : <p className="py-8 text-center text-sm text-muted-foreground">Las prioridades aparecerán a medida que se analicen partidas.</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Aperturas y ritmos</CardTitle><CardDescription>Rendimiento real, sin estimaciones</CardDescription></CardHeader><CardContent className="space-y-4">{(data?.openings ?? []).slice(0, 4).map((opening) => <div key={opening.opening}><div className="mb-1 flex justify-between gap-4 text-sm"><span className="truncate">{opening.opening}</span><span className="font-mono">{opening.win_rate}% · {opening.games}</span></div><Progress value={opening.win_rate}/></div>)}<div className="grid grid-cols-2 gap-2 border-t pt-4 sm:grid-cols-4">{(data?.rhythms ?? []).map((rhythm) => <div key={rhythm.rhythm} className="rounded-lg bg-muted p-2 text-center"><p className="text-xs capitalize text-muted-foreground">{rhythm.rhythm}</p><p className="font-mono font-medium">{rhythm.win_rate}%</p></div>)}</div></CardContent></Card>
    </section>
    <p className="flex items-center gap-2 text-xs text-muted-foreground"><Target className="size-3"/> Chess.com aporta partidas y ratings; Stockfish aporta evaluaciones; las categorías y fortalezas derivadas muestran su evidencia.</p>
  </div>;
}
