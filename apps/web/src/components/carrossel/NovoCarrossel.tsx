"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Formato } from "@videos-studio/core/carrossel";
import { novoCarrossel } from "@/app/actions-carrossel";

const campo = "mt-1 w-full rounded-md border border-borda bg-black/40 px-2.5 py-1.5 text-sm outline-none focus:border-destaque";
const rotulo = "text-[10px] font-semibold uppercase tracking-wider text-zinc-500";

export function NovoCarrossel() {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [modo, setModo] = useState<"branco" | "rascunho">("rascunho");
  const [f, setF] = useState({ titulo: "", tema: "", roteiro: "", slides: 7, formato: "4:5" as Formato });
  const [erro, setErro] = useState<string>();
  const [criando, criar] = useTransition();

  if (!aberto) return <button onClick={() => setAberto(true)} className="rounded-lg bg-destaque px-4 py-2 text-sm font-bold text-black">+ Novo carrossel</button>;

  return (
    <div className="mb-6 w-full max-w-xl rounded-xl border border-destaque/40 bg-painel p-5">
      <div className="mb-3 flex gap-1 text-xs">
        {(["rascunho", "branco"] as const).map((m) => (
          <button key={m} onClick={() => setModo(m)} className={`rounded-md px-3 py-1 ${modo === m ? "bg-destaque font-bold text-black" : "border border-borda text-zinc-300"}`}>{m === "rascunho" ? "Rascunho com o Claude" : "Em branco"}</button>
        ))}
      </div>
      <div className="space-y-3">
        <div><label className={rotulo}>Título (opcional)</label><input className={campo} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></div>
        {modo === "rascunho" && (
          <>
            <div><label className={rotulo}>Tema</label><input className={campo} value={f.tema} onChange={(e) => setF({ ...f, tema: e.target.value })} placeholder="do que fala o carrossel" /></div>
            <div><label className={rotulo}>Ou o caminho de um roteiro (.md / .txt)</label><input className={campo} value={f.roteiro} onChange={(e) => setF({ ...f, roteiro: e.target.value })} placeholder="/caminho/para/roteiro.md" /></div>
            <div className="flex gap-3">
              <div className="flex-1"><label className={rotulo}>Slides</label><input type="number" min={3} max={12} className={campo} value={f.slides} onChange={(e) => setF({ ...f, slides: Number(e.target.value) })} /></div>
              <div className="flex-1"><label className={rotulo}>Formato</label><select className={campo} value={f.formato} onChange={(e) => setF({ ...f, formato: e.target.value as Formato })}><option value="4:5">4:5</option><option value="1:1">1:1</option></select></div>
            </div>
            <p className="text-[11px] text-zinc-500">O Claude usa só o que estiver no tema ou no roteiro, sem inventar números ou fatos. O resultado é um rascunho para você editar.</p>
          </>
        )}
      </div>
      {erro && <p className="mt-3 text-sm text-red-400">{erro}</p>}
      <div className="mt-4 flex gap-2">
        <button disabled={criando} onClick={() => criar(async () => { setErro(undefined); const r = await novoCarrossel({ ...f, modo }); if ("erro" in r) setErro(r.erro); else router.push(`/carrosseis/${r.slug}`); })} className="rounded-md bg-destaque px-4 py-1.5 text-sm font-bold text-black disabled:opacity-50">{criando ? (modo === "rascunho" ? "Pedindo ao Claude…" : "Criando…") : "Criar"}</button>
        <button disabled={criando} onClick={() => setAberto(false)} className="rounded-md border border-borda px-3 py-1.5 text-sm">Cancelar</button>
      </div>
    </div>
  );
}
