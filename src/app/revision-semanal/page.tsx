"use client";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Clock3, Swords, Trophy, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Weekly = { games:number; ratingChange:number|null; minutes:number; winRate:number|null; categories:{category:string;count:number}[]; improved:string[]; newErrors:string[]; worstOpening?:{opening:string;games:number;wins:number}; priorities:string[] };

export default function WeeklyPage() {
  const [data, setData] = useState<Weekly | null>(null);
  useEffect(() => { fetch("/api/weekly").then((response) => response.json()).then(setData); }, []);
  const metrics: [string, string | number, LucideIcon][] = [
    ["Partidas", data?.games ?? 0, Swords],
    ["Elo", data?.ratingChange == null ? "—" : `${data.ratingChange > 0 ? "+" : ""}${data.ratingChange}`, Trophy],
    ["Win rate", data?.winRate == null ? "—" : `${data.winRate}%`, ArrowRight],
    ["Entrenamiento", `${data?.minutes ?? 0} min`, Clock3],
  ];
  const priorities = data?.priorities.length ? data.priorities : ["Completar el análisis pendiente", "Mantener 30 minutos diarios", "Revisar amenazas antes de mover"];
  return <div className="mx-auto max-w-6xl space-y-7">
    <header><p className="text-sm font-medium text-primary">Últimos 7 días</p><h1 className="text-4xl font-semibold">Revisión semanal</h1><p className="mt-2 text-muted-foreground">Un cierre automático basado únicamente en actividad registrada.</p></header>
    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{metrics.map(([label,value,Icon]) => <Card key={label}><CardContent className="pt-6"><Icon className="mb-4 size-5 text-primary"/><p className="text-sm text-muted-foreground">{label}</p><p className="metric-number">{value}</p></CardContent></Card>)}</section>
    <div className="grid gap-6 lg:grid-cols-2"><Card><CardHeader><CardTitle>Errores principales</CardTitle><CardDescription>Frecuencia durante la semana</CardDescription></CardHeader><CardContent className="space-y-3">{data?.categories.map((category,index) => <div key={category.category} className="flex justify-between rounded-lg bg-muted p-3"><span>{index + 1}. {category.category}</span><b>{category.count}</b></div>)}{!data?.categories.length ? <p className="text-sm text-muted-foreground">Aún no hay partidas analizadas esta semana.</p> : null}</CardContent></Card>
    <Card><CardHeader><CardTitle>3 prioridades próximas</CardTitle></CardHeader><CardContent className="space-y-3">{priorities.map((priority,index) => <div key={priority} className="flex items-center gap-3"><span className="grid size-8 place-items-center rounded-full bg-primary text-sm text-primary-foreground">{index + 1}</span><span>{priority}</span></div>)}{data?.improved.length ? <p className="rounded-lg bg-primary/10 p-3 text-sm"><b>Disminuyeron:</b> {data.improved.join(", ")}</p> : null}{data?.newErrors.length ? <p className="rounded-lg bg-destructive/5 p-3 text-sm"><b>Nuevos:</b> {data.newErrors.join(", ")}</p> : null}{data?.worstOpening ? <div className="mt-5 rounded-xl border p-4"><p className="flex items-center gap-2 font-medium"><BookOpen className="size-4"/> Apertura a revisar</p><p className="mt-1 text-sm text-muted-foreground">{data.worstOpening.opening} · {data.worstOpening.games} partidas</p></div> : null}</CardContent></Card></div>
  </div>;
}
