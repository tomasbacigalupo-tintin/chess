"use client";

import { useEffect, useMemo, useState } from "react";
import { Target } from "lucide-react";
import { ExerciseBoard, type Exercise } from "@/components/exercise-board";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type ErrorRow = Exercise & {
  game_id: number;
  ply: number;
  played_at: string;
  severity: string;
  opponent_name: string;
};

export default function ErrorsPage() {
  const [rows, setRows] = useState<ErrorRow[]>([]);
  const [selected, setSelected] = useState<ErrorRow | null>(null);

  useEffect(() => {
    fetch("/api/errors").then((response) => response.json()).then(setRows);
  }, []);

  const groups = useMemo(() => {
    const map = new Map<string, ErrorRow[]>();
    for (const row of rows) map.set(row.category, [...(map.get(row.category) ?? []), row]);
    return [...map].map(([category, items]) => {
      const numeric = items.filter((item) => Math.abs(item.eval_loss) < 90000);
      return {
        category,
        items,
        count: items.length,
        games: new Set(items.map((item) => item.game_id)).size,
        avg: numeric.length ? numeric.reduce((sum, item) => sum + item.eval_loss, 0) / numeric.length : null,
        mates: items.length - numeric.length,
      };
    }).sort((a, b) => b.count - a.count);
  }, [rows]);
  const totalGames = new Set(rows.map((row) => row.game_id)).size;

  return <div className="mx-auto max-w-7xl space-y-7">
    <header>
      <p className="mb-1 text-sm font-medium text-primary">Patrones repetidos</p>
      <h1 className="text-4xl font-semibold tracking-tight">Mis errores</h1>
      <p className="mt-2 text-muted-foreground">Posiciones objetivas de Stockfish, categorías heurísticas con confianza visible.</p>
    </header>
    <section className="grid gap-4 md:grid-cols-3">
      <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Errores detectados</p><p className="metric-number mt-2">{rows.length}</p></CardContent></Card>
      <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Partidas afectadas</p><p className="metric-number mt-2">{totalGames}</p></CardContent></Card>
      <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Patrón principal</p><p className="mt-2 text-xl font-semibold">{groups[0]?.category ?? "—"}</p></CardContent></Card>
    </section>
    <Card>
      <CardHeader><CardTitle>Tus errores más frecuentes</CardTitle><CardDescription>El porcentaje usa como denominador las partidas con al menos un error detectado.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        {groups.map((group) => <div key={group.category} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-center">
          <div><p className="font-medium">{group.category}</p><p className="text-xs text-muted-foreground">{group.games} partidas · {totalGames ? Math.round(100 * group.games / totalGames) : 0}% afectadas</p></div>
          <div className="sm:text-right"><p className="font-mono font-medium">{group.count}</p><p className="text-xs text-muted-foreground">ocurrencias</p></div>
          <div className="sm:text-right"><p className="font-mono font-medium">{group.avg === null ? "—" : (group.avg / 100).toFixed(1)}</p><p className="text-xs text-muted-foreground">peones prom.{group.mates ? ` · ${group.mates} mates` : ""}</p></div>
          <Button size="sm" variant="outline" onClick={() => setSelected(group.items[0])}>Practicar ejemplo</Button>
        </div>)}
        {!groups.length ? <div className="py-16 text-center"><Target className="mx-auto mb-3 size-8 text-muted-foreground"/><p className="text-muted-foreground">Los patrones aparecerán a medida que Stockfish termine partidas.</p></div> : null}
      </CardContent>
    </Card>
    <Card><CardHeader><CardTitle>Ejemplos concretos</CardTitle></CardHeader><CardContent className="grid gap-3 md:grid-cols-2">{rows.slice(0, 12).map((row) => <button key={row.id} onClick={() => setSelected(row)} className="flex items-center justify-between rounded-xl border p-4 text-left transition-colors hover:bg-muted"><span><span className="block font-medium">{row.category} · jugada {Math.ceil(row.ply / 2)}</span><span className="text-xs text-muted-foreground">vs {row.opponent_name} · {new Date(row.played_at).toLocaleDateString("es-AR")}</span></span><Badge variant={row.severity === "blunder" ? "destructive" : "secondary"}>{row.severity}</Badge></button>)}</CardContent></Card>
    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl"><DialogHeader><DialogTitle>Encontrá la mejor jugada</DialogTitle></DialogHeader>{selected ? <ExerciseBoard error={selected}/> : null}</DialogContent></Dialog>
  </div>;
}
