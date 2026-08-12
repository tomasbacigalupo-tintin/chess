"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Award, BarChart3, BrainCircuit, CalendarCheck, ChartNoAxesCombined, LayoutDashboard, Menu, Target, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const links = [
  ["/", "Dashboard", LayoutDashboard],
  ["/errores", "Mis errores", Target],
  ["/fortalezas", "Mis fortalezas", Award],
  ["/entrenamiento", "Entrenamiento", BrainCircuit],
  ["/estadisticas", "Estadísticas", BarChart3],
  ["/revision-semanal", "Revisión semanal", CalendarCheck],
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
    <Button variant="outline" size="icon" className="fixed left-4 top-4 z-50 lg:hidden" onClick={() => setOpen((value) => !value)} aria-label="Abrir navegación">{open ? <X/> : <Menu/>}</Button>
    <aside className={cn("fixed inset-y-0 left-0 z-40 w-[250px] border-r bg-card/95 p-5 backdrop-blur transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
      <Link href="/" className="mb-9 flex items-center gap-3" onClick={() => setOpen(false)}>
        <span className="grid size-10 place-items-center rounded-xl bg-primary text-xl text-primary-foreground">♞</span>
        <span><span className="block font-semibold">Jaque Diario</span><span className="text-xs text-muted-foreground">Entrenador personal</span></span>
      </Link>
      <nav className="space-y-1">
        {links.map(([href, label, Icon]) => <Link key={href} href={href} onClick={() => setOpen(false)} className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors", pathname === href ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}><Icon className="size-4"/>{label}</Link>)}
      </nav>
      <div className="absolute bottom-5 left-5 right-5 rounded-xl border bg-muted/50 p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-medium"><ChartNoAxesCombined className="size-4 text-primary"/> Objetivo de 6 meses</div>
        <p className="text-xs leading-relaxed text-muted-foreground">30 minutos por día. Consistencia antes que volumen.</p>
      </div>
    </aside>
    <main className="min-w-0 px-4 pb-12 pt-20 sm:px-7 lg:px-10 lg:pt-9">{children}</main>
  </div>;
}
