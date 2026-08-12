"use client";

import { useEffect, useState } from "react";
import { Award, Database, ShieldCheck, Sparkles, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

type Strength = {
  id: string;
  title: string;
  metric: string;
  summary: string;
  evidence: string;
  source: "Chess.com" | "Stockfish" | "Entrenamiento";
  confidence: "alta" | "media" | "exploratoria";
};
type Segment = { name: string; games: number; wins: number; draws: number; scoreRate: number };
type StrengthsResponse = {
  scope: string;
  overview: { games: number; analyzedGames: number; overallScore: number; cleanGames: number; cleanRate: number; blunderFree: number; blunderFreeRate: number; attempts: number };
  items: Strength[];
  segments: { openings: Segment[]; rhythms: Segment[]; colors: Segment[] };
};

const sourceStyle = { "Chess.com": "secondary", Stockfish: "default", Entrenamiento: "outline" } as const;

export default function StrengthsPage() {
  const [data, setData] = useState<StrengthsResponse | null>(null);
  useEffect(() => {
    const load = () => fetch("/api/strengths", { cache: "no-store" }).then((response) => response.json()).then(setData);
    load();
    const timer = window.setInterval(load, 10000);
    return () => window.clearInterval(timer);
  }, []);

  return <div className="mx-auto max-w-7xl space-y-7">
    <header>
      <p className="mb-1 flex items-center gap-2 text-sm font-medium text-primary"><Sparkles className="size-4"/> Evidencia positiva</p>
      <h1 className="text-4xl font-semibold tracking-tight">Tus fortalezas</h1>
      <p className="mt-2 max-w-3xl text-muted-foreground">{data?.scope ?? "Calculando fortalezas desde tu historial…"}</p>
    </header>

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card><CardContent className="pt-6"><Database className="mb-4 size-5 text-primary"/><p className="text-sm text-muted-foreground">Partidas analizadas</p><p className="metric-number mt-2">{data?.overview.analyzedGames ?? "—"}</p><p className="mt-1 text-xs text-muted-foreground">de {data?.overview.games ?? "—"} importadas</p></CardContent></Card>
      <Card><CardContent className="pt-6"><Award className="mb-4 size-5 text-primary"/><p className="text-sm text-muted-foreground">Puntuación global</p><p className="metric-number mt-2">{data ? `${data.overview.overallScore}%` : "—"}</p><p className="mt-1 text-xs text-muted-foreground">victoria 1 · tabla ½</p></CardContent></Card>
      <Card><CardContent className="pt-6"><ShieldCheck className="mb-4 size-5 text-primary"/><p className="text-sm text-muted-foreground">Mejor ritmo</p><p className="metric-number mt-2">{data?.segments.rhythms[0] ? `${data.segments.rhythms[0].scoreRate}%` : "—"}</p><p className="mt-1 text-xs capitalize text-muted-foreground">{data?.segments.rhythms[0]?.name ?? "sin muestra"} · {data?.segments.rhythms[0]?.games ?? 0} partidas</p></CardContent></Card>
      <Card><CardContent className="pt-6"><TrendingUp className="mb-4 size-5 text-primary"/><p className="text-sm text-muted-foreground">Mejor color</p><p className="metric-number mt-2">{data?.segments.colors[0] ? `${data.segments.colors[0].scoreRate}%` : "—"}</p><p className="mt-1 text-xs text-muted-foreground">{data?.segments.colors[0]?.name ?? "sin muestra"} · {data?.segments.colors[0]?.games ?? 0} partidas</p></CardContent></Card>
    </section>

    <section className="grid gap-4 lg:grid-cols-2">
      {(data?.items ?? []).map((strength) => <Card key={strength.id} className="overflow-hidden">
        <CardHeader className="pb-3"><div className="flex items-start justify-between gap-4"><div><CardDescription>{strength.title}</CardDescription><CardTitle className="mt-1 text-3xl font-mono">{strength.metric}</CardTitle></div><Badge variant={sourceStyle[strength.source]}>{strength.source}</Badge></div></CardHeader>
        <CardContent><p className="font-medium">{strength.summary}</p><p className="mt-2 text-sm text-muted-foreground">{strength.evidence}</p><p className="mt-4 text-xs uppercase tracking-wide text-muted-foreground">Evidencia {strength.confidence}</p></CardContent>
      </Card>)}
    </section>

    <section className="grid gap-6 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Aperturas que mejor te funcionan</CardTitle><CardDescription>Mínimo 10 partidas; ordenadas por puntuación, no sólo victorias.</CardDescription></CardHeader><CardContent className="space-y-4">{(data?.segments.openings ?? []).slice(0, 6).map((segment) => <div key={segment.name}><div className="mb-1 flex justify-between gap-4 text-sm"><span className="truncate">{segment.name}</span><span className="shrink-0 font-mono">{segment.scoreRate}% · {segment.games}</span></div><Progress value={segment.scoreRate}/></div>)}</CardContent></Card>
      <Card><CardHeader><CardTitle>Color y ritmo</CardTitle><CardDescription>Segmentos con muestra suficiente de tu historial real.</CardDescription></CardHeader><CardContent className="space-y-5"><div className="grid grid-cols-2 gap-3">{(data?.segments.colors ?? []).map((segment) => <div className="rounded-xl bg-muted p-4" key={segment.name}><p className="text-sm text-muted-foreground">{segment.name}</p><p className="mt-1 font-mono text-2xl font-semibold">{segment.scoreRate}%</p><p className="text-xs text-muted-foreground">{segment.games} partidas</p></div>)}</div><div className="space-y-3 border-t pt-5">{(data?.segments.rhythms ?? []).map((segment) => <div className="flex items-center justify-between rounded-lg border p-3" key={segment.name}><span className="capitalize">{segment.name}</span><span className="font-mono">{segment.scoreRate}% · {segment.games}</span></div>)}</div></CardContent></Card>
    </section>

    <p className="text-xs text-muted-foreground">No inferimos una fortaleza por ausencia de datos ni comparamos ritmos con escalas Elo distintas. Chess.com aporta resultados; Stockfish aporta la severidad de errores; los intentos de ejercicios provienen del entrenamiento.</p>
  </div>;
}
