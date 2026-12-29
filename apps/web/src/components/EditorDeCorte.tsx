"use client";
import { useEffect, useState, useTransition } from "react";
import { ajustarTrecho, dividirTrecho, removerTrecho } from "@/app/actions";
import type { ClipeCorte } from "@/lib/linhaDoTempo";

const PASSO = 0.05;
const arred = (n: number) => Math.round(n * 1000) / 1000;

function Campo({ rotulo, valor, aoMudar, pt }: { rotulo: string; valor: number; aoMudar: (v: number) => void; pt: string }) {
  return (
    <div>
      <label className="text-[10px] uppercase tracking-wider text-zinc-500">{rotulo}</label>
      <div className="mt-1 flex items-center gap-1">
        <button type="button" onClick={() => aoMudar(arred(valor - PASSO))} className="rounded border border-borda px-1.5 py-1 text-xs hover:border-destaque">−</button>
        <input data-pt={pt} type="number" step="0.01" value={valor} onChange={(e) => aoMudar(Number(e.target.value))} className="w-full min-w-0 rounded border border-borda bg-black/40 px-2 py-1 text-xs tabular-nums" />
        <button type="button" onClick={() => aoMudar(arred(valor + PASSO))} className="rounded border border-borda px-1.5 py-1 text-xs hover:border-destaque">+</button>
      </div>
    </div>
  );
}

/** Edita o trecho selecionado na linha do tempo: início/fim no bruto, dividir, remover. */
export function EditorDeCorte({ slug, corte, tempoNoCorte }: { slug: string; corte: ClipeCorte | null; tempoNoCorte?: number }) {
  const [inicio, setInicio] = useState(0);
  const [fim, setFim] = useState(0);
  const [divisao, setDivisao] = useState(0);
  const [erro, setErro] = useState<string>();
  const [ocupado, executar] = useTransition();

  // trocou de trecho (ou o plano foi regravado): recarrega os campos
  useEffect(() => {
    if (!corte) return;
    setInicio(corte.origemInicio);
    setFim(corte.origemFim);
    setDivisao(arred(tempoNoCorte ?? (corte.origemInicio + corte.origemFim) / 2));
    setErro(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corte?.bloco, corte?.indice, corte?.origemInicio, corte?.origemFim]);

  if (!corte) {
    return (
      <section className="rounded-lg border border-dashed border-borda p-4 text-xs text-zinc-500">
        Clique num trecho da faixa <b>Vídeo</b> para ajustar onde ele começa e termina.
      </section>
    );
  }

  const rodar = (fn: () => Promise<{ erro?: string }>) => executar(async () => setErro((await fn()).erro));
  const alterado = inicio !== corte.origemInicio || fim !== corte.origemFim;

  return (
    <section className="rounded-lg border border-destaque/40 bg-black/20 p-4">
      <h3 className="text-sm font-semibold">{corte.bloco} <span className="font-normal text-zinc-500">· trecho {corte.indice + 1}</span></h3>
      <p className="mt-0.5 truncate text-[11px] text-zinc-500" title={corte.arquivo}>{corte.arquivo}</p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Campo pt="inicio" rotulo="Início (s do bruto)" valor={inicio} aoMudar={setInicio} />
        <Campo pt="fim" rotulo="Fim (s do bruto)" valor={fim} aoMudar={setFim} />
      </div>
      <p className="mt-2 text-[11px] text-zinc-500">Duração: {Math.max(0, fim - inicio).toFixed(2)}s</p>

      <div className="mt-3 flex flex-wrap gap-1">
        {corte.palavras.map((w, k) => {
          const dentro = w.f > inicio && w.i < fim;
          return (
            <button
              key={k}
              type="button"
              title={`${w.i.toFixed(2)}–${w.f.toFixed(2)}s`}
              onClick={(e) => (e.shiftKey ? setFim(arred(w.f + 0.05)) : setInicio(arred(Math.max(0, w.i - 0.05))))}
              className={`rounded px-1 py-0.5 text-[11px] ${dentro ? "bg-white/10 text-zinc-100" : "text-zinc-600 line-through"} hover:bg-destaque/30`}
            >
              {w.t}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-[10px] text-zinc-600">Clique numa palavra: o trecho começa nela. Shift+clique: termina nela.</p>

      <button data-pt="salvar-ajuste" disabled={ocupado || !alterado} onClick={() => rodar(() => ajustarTrecho(slug, corte.bloco, corte.indice, corte.arquivo, inicio, fim))} className="mt-3 w-full rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40">
        Salvar ajuste
      </button>

      <div className="mt-4 border-t border-borda pt-3">
        <Campo pt="divisao" rotulo="Dividir em (s do bruto)" valor={divisao} aoMudar={setDivisao} />
        <div className="mt-2 flex gap-2">
          <button data-pt="dividir" disabled={ocupado} onClick={() => rodar(() => dividirTrecho(slug, corte.bloco, corte.indice, divisao))} className="flex-1 rounded-md border border-borda px-2 py-1.5 text-xs hover:border-destaque disabled:opacity-40">Dividir</button>
          <button data-pt="remover" disabled={ocupado} onClick={() => rodar(() => removerTrecho(slug, corte.bloco, corte.indice))} className="flex-1 rounded-md border border-borda px-2 py-1.5 text-xs text-red-300 hover:border-red-400 disabled:opacity-40">Remover trecho</button>
        </div>
      </div>
      {erro && <p className="mt-2 text-xs text-red-400">{erro}</p>}
    </section>
  );
}
