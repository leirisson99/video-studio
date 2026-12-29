"use client";
import { useState, type ReactNode } from "react";
import type { DadosTimeline } from "@/lib/linhaDoTempo";
import { Icone } from "./Icones";
import { timecode } from "./Monitor";

type Aba = { id: string; rotulo: string; icone: string; emBreve?: boolean };
const ABAS: Aba[] = [
  { id: "plano", rotulo: "Plano", icone: "plano" },
  { id: "texto", rotulo: "Texto", icone: "texto" },
  { id: "legendas", rotulo: "Legendas", icone: "legenda" },
  { id: "audio", rotulo: "Áudio", icone: "audio" },
  { id: "filtros", rotulo: "Filtros", icone: "filtro", emBreve: true },
  { id: "camadas", rotulo: "Camadas", icone: "efeito" },
  { id: "formato", rotulo: "Formato", icone: "plano" },
  { id: "transicoes", rotulo: "Transições", icone: "transicao", emBreve: true },
];

function Lista({ itens, vazio, aoBuscar }: { itens: { texto: string; inicio: number; fim: number }[]; vazio: string; aoBuscar: (t: number) => void }) {
  if (!itens.length) return <p className="p-4 text-sm text-zinc-500">{vazio}</p>;
  return (
    <ul className="space-y-1.5 p-3">
      {itens.map((t, i) => (
        <li key={i}>
          <button type="button" onClick={() => aoBuscar(t.inicio)} className="w-full rounded-lg bg-white/5 px-3 py-2 text-left transition hover:bg-white/10">
            <span className="block font-mono text-[10px] text-zinc-500">{timecode(t.inicio)} → {timecode(t.fim)}</span>
            <span className="mt-0.5 block text-sm text-zinc-100">{t.texto}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Painel esquerdo com abas de ícone, como nos editores de vídeo. As abas "em breve" ainda não fazem nada. */
export function AbasEsquerda({ plano, dados, aoBuscar, audio, camadas, formato }: { plano: ReactNode; dados: DadosTimeline; aoBuscar: (t: number) => void; audio: ReactNode; camadas: ReactNode; formato: ReactNode }) {
  const [aba, setAba] = useState("plano");
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-white/5 p-1.5" role="tablist" aria-label="Painéis">
        {ABAS.map((a) => (
          <button
            key={a.id}
            role="tab"
            aria-selected={aba === a.id}
            type="button"
            disabled={a.emBreve}
            title={a.emBreve ? `${a.rotulo}: em breve` : a.rotulo}
            onClick={() => setAba(a.id)}
            className={`flex min-w-14 flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] transition ${aba === a.id ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"} ${a.emBreve ? "cursor-not-allowed opacity-35 hover:bg-transparent" : ""}`}
          >
            {Icone[a.icone]({ className: "size-5" })}
            {a.rotulo}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {aba === "plano" && <div className="space-y-2 p-3">{plano}</div>}
        {aba === "texto" && <Lista itens={dados.telas} vazio="Nenhum texto na tela neste plano." aoBuscar={aoBuscar} />}
        {aba === "legendas" && <Lista itens={dados.legendas} vazio="As legendas aparecem depois da etapa de legendas." aoBuscar={aoBuscar} />}
        {aba === "audio" && audio}
        {aba === "camadas" && camadas}
        {aba === "formato" && formato}
      </div>
    </div>
  );
}
