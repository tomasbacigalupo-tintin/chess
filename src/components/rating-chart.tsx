"use client";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
export function RatingChart({ data }: { data: { date: string; rating: number }[] }) {
  if (!data.length) return <div className="grid h-56 place-items-center text-sm text-muted-foreground">La evolución aparecerá al importar partidas.</div>;
  return <ResponsiveContainer width="100%" height={230}><AreaChart data={data} margin={{ left: -20, right: 8 }}><defs><linearGradient id="rating" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--primary)" stopOpacity={.35}/><stop offset="95%" stopColor="var(--primary)" stopOpacity={0}/></linearGradient></defs><XAxis dataKey="date" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={40}/><YAxis domain={["dataMin - 30", "dataMax + 30"]} tick={{ fontSize: 11 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ borderRadius: 12, border: "1px solid var(--border)" }}/><Area type="monotone" dataKey="rating" stroke="var(--primary)" strokeWidth={2.5} fill="url(#rating)" /></AreaChart></ResponsiveContainer>;
}

