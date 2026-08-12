"use client";
import { Chess } from "chess.js";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const symbols: Record<string,string>={wp:"♙",wn:"♘",wb:"♗",wr:"♖",wq:"♕",wk:"♔",bp:"♟",bn:"♞",bb:"♝",br:"♜",bq:"♛",bk:"♚"};
export type Exercise = { id:number; fen:string; best_move:string; best_san:string; played_san:string; evaluation_before:number; evaluation_after:number; eval_loss:number; pv:string; category:string; confidence:number; heuristic_reason:string; url:string };

export function ExerciseBoard({ error }: { error: Exercise }) {
  const [selected,setSelected]=useState<string|null>(null); const [attempt,setAttempt]=useState<string|null>(null); const [correct,setCorrect]=useState<boolean|null>(null); const [revealed,setRevealed]=useState(false);
  const chess=useMemo(()=>new Chess(error.fen),[error.fen]); const turn=chess.turn();
  const squares=useMemo(()=>{ const board=chess.board().flat().map(p=>p?{square:p.square,piece:symbols[p.color+p.type]}:{square:"",piece:""}); return turn==="w"?board:board.toReversed(); },[chess,turn]);
  const choose=async(square:string)=>{ if(revealed||!square)return; if(!selected){setSelected(square);return;} const move=`${selected}${square}`; setAttempt(move); setSelected(null); const response=await fetch("/api/attempts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mistakeId:error.id,move})}); const result=await response.json(); setCorrect(result.correct); };
  return <div className="grid gap-6 md:grid-cols-[minmax(280px,430px)_1fr]"><div className="aspect-square overflow-hidden rounded-xl border shadow-sm">{squares.map((item,index)=><button key={index} onClick={()=>choose(item.square)} className={`board-square float-left aspect-square w-[12.5%] ${(Math.floor(index/8)+index)%2?"bg-[#55735f]":"bg-[#ede7d3]"} ${selected===item.square?"ring-4 ring-inset ring-amber-400":""}`} aria-label={item.square||`casilla ${index}`}>{item.piece}</button>)}</div><div className="space-y-4"><div><Badge>{error.category}</Badge><p className="mt-3 text-sm text-muted-foreground">Jugaste <b className="text-foreground">{error.played_san}</b>. Elegí origen y destino de la jugada que harías.</p></div>{attempt?<div className={`rounded-lg border p-3 text-sm ${correct?"border-primary/50 bg-primary/10":"border-destructive/40 bg-destructive/5"}`}>{correct?"¡Correcto! Encontraste la jugada de Stockfish.":"No coincide con la mejor jugada. Probá de nuevo o revelá la solución."}</div>:null}<Button onClick={()=>setRevealed(true)} variant="outline">Revelar solución</Button>{revealed?<div className="space-y-2 rounded-xl bg-muted p-4"><p className="font-medium">Mejor jugada: {error.best_san} <span className="font-mono text-xs text-muted-foreground">({error.best_move})</span></p><p className="text-sm text-muted-foreground">Variante: <span className="font-mono">{error.pv}</span></p><p className="text-sm">Pérdida: <b>{(error.eval_loss/100).toFixed(2)} peones</b></p><p className="text-xs text-muted-foreground">{error.heuristic_reason} Confianza de categoría: {Math.round(error.confidence*100)}%.</p><a className="text-sm font-medium text-primary underline" href={error.url} target="_blank" rel="noreferrer">Abrir partida en Chess.com</a></div>:null}</div></div>;
}

