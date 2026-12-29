"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Icone } from "./Icones";

/** Barra do projeto: voltar, nome, etapas e o botão Exportar, que abre aprovação e render final. */
export function TopoEditor({ titulo, etapas, exportar, aguardando }: { titulo: string; etapas: ReactNode; exportar: ReactNode; aguardando: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <header className="relative flex h-11 shrink-0 items-center gap-3 rounded-xl border border-white/5 bg-[#18181b] px-3">
      <Link href="/episodios" title="Voltar aos episódios" className="grid size-7 place-items-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white">
        {Icone.voltar({ className: "size-4" })}
      </Link>
      <h1 className="min-w-0 truncate text-sm font-semibold">{titulo}</h1>
      <div className="ml-auto hidden min-w-0 overflow-hidden 2xl:block [&_li]:whitespace-nowrap [&_ol]:flex-nowrap [&_ol]:gap-x-3">{etapas}</div>
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="relative flex items-center gap-1.5 rounded-lg bg-destaque px-3.5 py-1.5 text-xs font-bold text-black transition hover:brightness-110"
      >
        {Icone.exportar({ className: "size-4" })}
        Exportar
        {aguardando && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-red-500 ring-2 ring-[#18181b]" title="Falta a sua aprovação" />}
      </button>
      {aberto && (
        <div className="absolute right-0 top-12 z-50 w-[26rem] max-w-[calc(100vw-1rem)] rounded-xl border border-white/10 bg-[#1f1f23] p-4 shadow-2xl shadow-black/60">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Exportar</h2>
            <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
              {Icone.fechar({ className: "size-4" })}
            </button>
          </div>
          <div className="max-h-[70vh] space-y-3 overflow-auto">{exportar}</div>
        </div>
      )}
    </header>
  );
}
