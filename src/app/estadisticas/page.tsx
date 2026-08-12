"use client";
import { FormEvent, useEffect, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Stats = { games:number; timeline:{date:string;rating:number;winRate:number;errors:number;blunders:number;avgLoss:number}[]; categories:{category:string;count:number}[] };

export default function StatisticsPage() {
  const [data,setData] = useState<Stats>({games:0,timeline:[],categories:[]});
  const load = (params = "") => fetch(`/api/statistics?${params}`).then((response) => response.json()).then(setData);
  useEffect(() => { load(); }, []);
  const filter = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); load(new URLSearchParams(new FormData(event.currentTarget) as never).toString()); };
  return <div className="mx-auto max-w-7xl space-y-7">
    <header><p className="text-sm font-medium text-primary">Filtros sobre datos reales</p><h1 className="text-4xl font-semibold">Estadísticas</h1></header>
    <Card><CardContent className="pt-6"><form onSubmit={filter} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
      <Input name="from" type="date" aria-label="Desde"/><Input name="to" type="date" aria-label="Hasta"/><Input name="opening" placeholder="Apertura exacta" aria-label="Apertura"/>
      <Select name="color"><SelectTrigger><SelectValue placeholder="Color"/></SelectTrigger><SelectContent><SelectItem value="white">Blancas</SelectItem><SelectItem value="black">Negras</SelectItem></SelectContent></Select>
      <Select name="rhythm"><SelectTrigger><SelectValue placeholder="Ritmo"/></SelectTrigger><SelectContent>{["bullet","blitz","rapid","daily"].map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select>
      <Select name="result"><SelectTrigger><SelectValue placeholder="Resultado"/></SelectTrigger><SelectContent><SelectItem value="win">Victoria</SelectItem><SelectItem value="draw">Tablas</SelectItem><SelectItem value="loss">Derrota</SelectItem></SelectContent></Select><Button>Aplicar</Button>
    </form></CardContent></Card>
    <section className="grid gap-6 lg:grid-cols-2"><Card><CardHeader><CardTitle>Elo y win rate · {data.games} partidas</CardTitle></CardHeader><CardContent><ResponsiveContainer width="100%" height={280}><AreaChart data={data.timeline}><CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="date" tick={{fontSize:10}} minTickGap={40}/><YAxis/><Tooltip/><Area dataKey="rating" stroke="var(--primary)" fill="var(--accent)"/></AreaChart></ResponsiveContainer></CardContent></Card>
    <Card><CardHeader><CardTitle>Errores por partida</CardTitle></CardHeader><CardContent><ResponsiveContainer width="100%" height={280}><BarChart data={data.timeline}><CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="date" tick={{fontSize:10}} minTickGap={40}/><YAxis/><Tooltip/><Bar dataKey="errors" fill="var(--chart-2)" radius={[4,4,0,0]}/><Bar dataKey="blunders" fill="var(--chart-3)" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></CardContent></Card></section>
    <Card><CardHeader><CardTitle>Categorías de errores</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.categories.map((category) => <div className="flex justify-between rounded-lg bg-muted p-3" key={category.category}><span>{category.category}</span><b className="font-mono">{category.count}</b></div>)}</CardContent></Card>
  </div>;
}
