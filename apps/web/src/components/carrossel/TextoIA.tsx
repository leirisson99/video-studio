"use client";
import { useState, useTransition } from "react";
import { ACOES_TEXTO, ROTULO_ACAO_TEXTO, aplicarTexto, type AcaoTexto, type Carrossel, type Slide, type TextoDoSlide } from "@videos-studio/core/carrossel";
import { gerarTextoAction } from "@/app/actions-carrossel";

const RAPIDAS: AcaoTexto[] = ["gerar", "encurtar", "direto", "corrigir"];

/** Gera ou reescreve o texto do slide com o Claude. Mostra a proposta; só entra no slide se a pessoa aceitar. */
export function TextoIA({ carrossel, indice, aoUsar }: { carrossel: Carrossel; indice: number; aoUsar: (s: Slide) => void | Promise<void> }) {
  const [pedido, setPedido] = useState("");
  const [proposta, setProposta] = useState<{ texto: TextoDoSlide; slide: Slide } | null>(null);
  const [erro, setErro] = useState("");
  const [custo, setCusto] = useState<number>();
  const [acaoAtual, setAcaoAtual] = useState<AcaoTexto>();
  const [pend, iniciar] = useTransition();
  const slide = carrossel.slides[indice];

  const pedir = (acao: AcaoTexto) =>
    iniciar(async () => {
      setErro("");
      setProposta(null);
      setAcaoAtual(acao);
      const r = await gerarTextoAction(carrossel.slug, { titulo: carrossel.titulo, formato: carrossel.formato, marca: carrossel.marca, slides: carrossel.slides }, indice, acao, acao === "livre" ? pedido : undefined);
      if ("erro" in r) return setErro(r.erro);
      setCusto(r.custoUsd);
      setProposta({ texto: r.texto, slide: aplicarTexto(slide, r.texto) });
    });

  const linhas = (s: Slide) => (s.tipo === "lista" ? s.itens.map((i) => `• ${i}`).join("\n") : s.texto);
  return (
    <div className="mb-4 rounded-xl border border-destaque/30 bg-destaque/[0.04] p-3">
      <div className="flex items-center gap-2">
        <span className="text-sm">✨</span>
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-destaque">Texto com IA</h3>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {RAPIDAS.map((a) => (
          <button key={a} disabled={pend} onClick={() => pedir(a)} data-ia={a} className="rounded-full border border-borda px-2.5 py-1 text-xs text-zinc-200 hover:border-destaque disabled:opacity-40">{ROTULO_ACAO_TEXTO[a]}</button>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5">
        <input value={pedido} onChange={(e) => setPedido(e.target.value)} onKeyDown={(e) => e.key === "Enter" && pedido.trim() && !pend && pedir("livre")} placeholder="Ex.: explique como se fosse para um iniciante" className="min-w-0 flex-1 rounded-md border border-borda bg-black/40 px-2.5 py-1.5 text-xs outline-none focus:border-destaque" />
        <button disabled={pend || !pedido.trim()} onClick={() => pedir("livre")} className="rounded-md bg-destaque px-3 text-xs font-bold text-black disabled:opacity-40">Pedir</button>
      </div>
      {pend && <p className="mt-2 flex items-center gap-2 text-xs text-zinc-400"><span className="inline-block size-3 animate-spin rounded-full border-2 border-current border-t-transparent" /> O Claude está escrevendo ({ROTULO_ACAO_TEXTO[acaoAtual ?? "gerar"].toLowerCase()})…</p>}
      {erro && <p className="mt-2 rounded-md bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300">{erro}</p>}
      {proposta && !pend && (
        <div className="mt-3 rounded-lg border border-borda bg-black/30 p-2.5 text-xs" data-proposta>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Proposta</p>
          <p className="mt-1 whitespace-pre-wrap font-semibold text-zinc-100">{proposta.slide.titulo}</p>
          {linhas(proposta.slide) && <p className="mt-1 whitespace-pre-wrap text-zinc-300">{linhas(proposta.slide)}</p>}
          {proposta.slide.tipo === "cta" && proposta.slide.destaque && <p className="mt-1 text-destaque">Botão: {proposta.slide.destaque}</p>}
          <div className="mt-2 flex items-center gap-2">
            <button onClick={() => { const n = proposta.slide; setProposta(null); void aoUsar(n); }} className="rounded-md bg-destaque px-3 py-1 font-bold text-black">Usar no slide</button>
            <button onClick={() => setProposta(null)} className="text-zinc-400 hover:text-zinc-200">Descartar</button>
            {custo !== undefined && <span className="ml-auto text-[10px] text-zinc-600">≈ US$ {custo.toFixed(2)}</span>}
          </div>
        </div>
      )}
      <p className="mt-2 text-[10px] leading-snug text-zinc-600">Usa só o tema/roteiro e os outros slides. Confira números e nomes antes de usar.</p>
    </div>
  );
}
