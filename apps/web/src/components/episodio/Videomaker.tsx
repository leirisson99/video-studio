"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Briefing, Conversa } from "@videos-studio/core/videomaker-meta";
import { resumoDoVisual } from "@videos-studio/core/estilo-visual-meta";
import { EFEITOS_PADRAO } from "@videos-studio/core/efeitos-meta";
import { aceitarBriefingAction, carregarConversaAction, conversarAction, recomecarConversaAction } from "@/app/actions-videomaker";
import { aplicarEdicoes } from "@/app/actions";

const nomeEfeito = (id: string) => EFEITOS_PADRAO.find((e) => e.id === id)?.nome ?? id;

function ResumoDoBriefing({ b }: { b: Briefing }) {
  const linhas = resumoDoVisual(b.visual, nomeEfeito);
  return (
    <div data-testid="briefing" className="rounded-lg border border-amber-400/40 bg-amber-400/5 p-3 text-xs text-zinc-300">
      <p className="font-semibold text-amber-300">Briefing proposto</p>
      <p className="mt-1"><b>Objetivo:</b> {b.objetivo}</p>
      {b.publico && <p><b>Público:</b> {b.publico}</p>}
      {b.tom && <p><b>Tom:</b> {b.tom}</p>}
      {b.ritmo && <p><b>Ritmo:</b> {b.ritmo}</p>}
      {linhas.length > 0 && <ul className="mt-1 list-disc pl-4">{linhas.map((l) => <li key={l}>{l}</li>)}</ul>}
      {b.visual.motivos.length > 0 && <ul className="mt-1 list-disc pl-4 text-zinc-400">{b.visual.motivos.map((m) => <li key={m}>{m}</li>)}</ul>}
      {b.observacoes.length > 0 && <p className="mt-1 text-zinc-400"><b>Anotado como orientação (o sistema ainda não aplica sozinho):</b> {b.observacoes.join("; ")}</p>}
    </div>
  );
}

/**
 * Chat do videomaker: o Claude pergunta o que a pessoa quer para este vídeo e monta um briefing.
 * Nada muda até a pessoa aceitar; o que for aceito vale só para este episódio.
 */
export function Videomaker({ slug, pendente, roteiro }: { slug: string; pendente: boolean; /** Modo rascunho (tela de Novo episódio): o episódio ainda não existe, a conversa parte deste roteiro. */ roteiro?: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(!!roteiro);
  const [conversa, setConversa] = useState<Conversa | null>(null);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [pend, iniciar] = useTransition();
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => { setConversa(null); setErro(""); carregarConversaAction(slug, roteiro).then(setConversa); }, [slug, roteiro]);
  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [conversa, pend, aberto]);

  const enviar = (t: string | null) =>
    iniciar(async () => {
      setErro("");
      if (t) setConversa((c) => ({ mensagens: [...(c?.mensagens ?? []), { papel: "voce", texto: t }], briefing: c?.briefing ?? null, aceito: false }));
      setTexto("");
      const r = await conversarAction(slug, t, roteiro);
      if ("erro" in r) setErro(r.erro); else setConversa(r);
    });

  const abrir = () => {
    setAberto(true);
    if (conversa && conversa.mensagens.length === 0 && !pend) enviar(null);
  };
  const emLinha = !!roteiro;

  const aceitar = () =>
    iniciar(async () => {
      setErro("");
      const r = await aceitarBriefingAction(slug, roteiro);
      if ("erro" in r) setErro(r.erro); else setConversa(r);
    });

  if (!aberto) {
    return (
      <button data-testid="videomaker-abrir" onClick={abrir} className="flex shrink-0 items-center gap-2 rounded-xl border border-white/5 bg-[#18181b] px-4 py-2.5 text-left text-sm text-zinc-300 hover:border-amber-400/40">
        <span aria-hidden>🎬</span>
        <span className="font-semibold">Videomaker</span>
        <span className="text-xs text-zinc-500">{conversa?.aceito ? "Briefing aceito neste episódio · conversar de novo" : "Converse com o Claude sobre o que você quer neste vídeo"}</span>
      </button>
    );
  }

  const ultimoEhClaude = conversa?.mensagens.at(-1)?.papel === "claude";
  return (
    <section data-testid="videomaker" className={emLinha ? "flex h-[30rem] flex-col overflow-hidden rounded-xl border border-amber-400/40 bg-[#18181b]" : "fixed bottom-3 right-3 z-40 flex h-[min(34rem,calc(100vh-6rem))] w-[min(32rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-amber-400/40 bg-[#18181b] shadow-2xl shadow-black/60"}>
      <header className={`flex items-center gap-2 border-b border-white/5 px-3 py-2 text-sm`}>
        <span aria-hidden>🎬</span><b>Videomaker</b>
        <span className="text-xs text-zinc-500">pergunta o que você quer; nada muda sem o seu aceite</span>
        <span className="flex-1" />
        {conversa && conversa.mensagens.length > 0 && (
          <button disabled={pend} onClick={() => iniciar(async () => { setConversa(await recomecarConversaAction(slug, roteiro)); })} className="text-xs text-zinc-400 hover:text-zinc-200">Recomeçar</button>
        )}
        {!emLinha && <button data-testid="videomaker-fechar" onClick={() => setAberto(false)} className="rounded px-2 text-zinc-400 hover:bg-white/5" aria-label="Recolher">▾</button>}
      </header>

      <div className="min-h-0 flex-1 space-y-2 overflow-auto px-3 py-2 text-sm">
        {conversa?.mensagens.length === 0 && !pend && (emLinha
          ? <button data-testid="videomaker-comecar" onClick={() => enviar(null)} className="rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black">Começar a conversa</button>
          : <p className="text-xs text-zinc-500">Carregando…</p>)}
        {conversa?.mensagens.map((m, i) => (
          <p key={i} data-papel={m.papel} className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 ${m.papel === "claude" ? "bg-white/5 text-zinc-200" : "ml-auto bg-amber-400/15 text-zinc-100"}`}>{m.texto}</p>
        ))}
        {pend && <p className="text-xs text-zinc-500">O Claude está pensando…</p>}
        {conversa?.briefing && !pend && (
          <div className="space-y-2">
            <ResumoDoBriefing b={conversa.briefing} />
            {conversa.aceito ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-emerald-400">{emLinha ? "Aceito: vai orientar os cortes e o visual quando você clicar em “Editar automaticamente”." : "Aceito: vale só para este episódio."}</span>
                {pendente && !emLinha && <button data-testid="videomaker-aplicar" onClick={() => iniciar(async () => { await aplicarEdicoes(slug); router.refresh(); })} className="rounded-md bg-destaque px-3 py-1.5 font-bold text-black">Aplicar na prévia (refaz o vídeo)</button>}
              </div>
            ) : (
              <button data-testid="videomaker-aceitar" onClick={aceitar} className="rounded-md bg-destaque px-3 py-1.5 text-xs font-bold text-black">Aceitar este briefing</button>
            )}
          </div>
        )}
        {erro && <p className="text-xs text-red-300">{erro}</p>}
        <div ref={fim} />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); if (texto.trim() && !pend) enviar(texto.trim()); }} className="flex gap-2 border-t border-white/5 p-2">
        <input data-testid="videomaker-texto" value={texto} onChange={(e) => setTexto(e.target.value)} disabled={pend} placeholder={ultimoEhClaude ? "Responda ao videomaker…" : "Escreva aqui…"} className="min-w-0 flex-1 rounded-md border border-white/10 bg-black/30 px-3 py-1.5 text-sm" />
        <button disabled={pend || !texto.trim()} className="rounded-md bg-destaque px-3 py-1.5 text-sm font-bold text-black disabled:opacity-40">Enviar</button>
      </form>
    </section>
  );
}
