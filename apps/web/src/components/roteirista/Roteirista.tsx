"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ResumoConversa } from "@videos-studio/core/roteirista-meta";
import { carregarConversaRoteiroAction, conversarRoteiristaAction, listarConversasAction, novaConversaAction, salvarRoteiroAction, type ConversaComResumo } from "@/app/actions-roteirista";

const SUGESTOES = ["Quero um vídeo sobre minha transição de suporte para IA", "Tenho uma ideia, mas ainda não sei o gancho", "Quero explicar um conceito técnico de forma simples"];

export function Roteirista({ conversas: inicial }: { conversas: ResumoConversa[] }) {
  const router = useRouter();
  const [lista, setLista] = useState(inicial);
  const [conversa, setConversa] = useState<ConversaComResumo | null>(null);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [pend, iniciar] = useTransition();
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [conversa, pend]);

  const recarregarLista = async () => setLista(await listarConversasAction());

  const turno = (id: string, t: string | null) =>
    iniciar(async () => {
      setErro(""); setAviso("");
      if (t) setConversa((c) => (c ? { ...c, mensagens: [...c.mensagens, { papel: "voce", texto: t }] } : c));
      setTexto("");
      const r = await conversarRoteiristaAction(id, t);
      if ("erro" in r) setErro(r.erro); else { setConversa(r); recarregarLista(); }
    });

  const nova = (primeira?: string) =>
    iniciar(async () => {
      setErro(""); setAviso("");
      const c = await novaConversaAction();
      setConversa(c);
      const r = await conversarRoteiristaAction(c.id, primeira ?? null);
      if ("erro" in r) setErro(r.erro); else setConversa(r);
      recarregarLista();
    });

  const abrir = async (id: string) => {
    setErro(""); setAviso("");
    const c = await carregarConversaRoteiroAction(id);
    if (c) setConversa(c);
  };

  const salvar = (depois?: boolean) =>
    iniciar(async () => {
      if (!conversa) return;
      setErro(""); setAviso("");
      const r = await salvarRoteiroAction(conversa.id);
      if ("erro" in r) return setErro(r.erro);
      setConversa({ ...conversa, arquivo: r.arquivo });
      if (depois) router.push(`/episodios/novo?roteiro=${encodeURIComponent(r.arquivo)}`);
      else setAviso(`Salvo em ${r.arquivo}`);
    });

  const campo = "rounded-lg border border-borda bg-painel px-3 py-2 text-sm outline-none focus:border-destaque";
  const r = conversa?.resumo;
  const mensagens = conversa?.mensagens ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,1fr)]" style={{ minHeight: "60vh" }}>
      {/* chat */}
      <section className="flex min-h-[28rem] flex-col rounded-xl border border-borda bg-painel">
        <div className="flex items-center gap-2 border-b border-borda p-3">
          <select value={conversa?.id ?? ""} onChange={(e) => e.target.value && abrir(e.target.value)} className={`${campo} min-w-0 flex-1 py-1.5`}>
            <option value="">{lista.length ? "Conversas anteriores…" : "Nenhuma conversa ainda"}</option>
            {lista.map((c) => <option key={c.id} value={c.id}>{c.titulo}{c.temRoteiro ? " ✓" : ""}</option>)}
          </select>
          <button id="rot-nova" disabled={pend} onClick={() => nova()} className="shrink-0 rounded-lg border border-borda px-3 py-1.5 text-sm hover:bg-white/5 disabled:opacity-40">+ Nova conversa</button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ maxHeight: "60vh" }}>
          {!conversa && (
            <div className="space-y-3 py-6 text-center">
              <p className="font-semibold">Vamos escrever um roteiro?</p>
              <p className="text-sm text-zinc-400">Conte a ideia, mesmo que solta. O roteirista faz as perguntas que faltam.</p>
              <div className="flex flex-col items-center gap-2 pt-2">
                {SUGESTOES.map((s) => <button key={s} disabled={pend} onClick={() => nova(s)} className="rounded-full border border-borda px-3 py-1.5 text-xs text-zinc-300 hover:border-destaque hover:text-destaque disabled:opacity-40">{s}</button>)}
                <button disabled={pend} onClick={() => nova()} className="mt-1 text-xs text-destaque hover:underline">ou começar com uma pergunta do roteirista</button>
              </div>
            </div>
          )}
          {mensagens.map((m, i) => (
            <div key={i} className={`flex ${m.papel === "voce" ? "justify-end" : ""}`}>
              <p className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${m.papel === "voce" ? "bg-destaque/20 text-zinc-100" : "bg-white/5 text-zinc-200"}`}>{m.texto}</p>
            </div>
          ))}
          {pend && <p className="flex items-center gap-2 text-xs text-zinc-500"><span className="inline-block size-3 animate-spin rounded-full border-2 border-zinc-500 border-t-transparent" />O roteirista está pensando…</p>}
          {erro && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">{erro}</p>}
          <div ref={fim} />
        </div>

        {conversa && (
          <form className="flex items-end gap-2 border-t border-borda p-3" onSubmit={(e) => { e.preventDefault(); if (texto.trim() && !pend) turno(conversa.id, texto.trim()); }}>
            <textarea
              id="rot-texto"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (texto.trim() && !pend) turno(conversa.id, texto.trim()); } }}
              rows={2}
              placeholder={conversa.roteiro ? "Peça um ajuste (ex.: gancho mais forte, mais curto)…" : "Responda ou conte mais…"}
              className={`${campo} flex-1 resize-none`}
            />
            <button disabled={pend || !texto.trim()} className="rounded-lg bg-destaque px-4 py-2 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40">Enviar</button>
          </form>
        )}
      </section>

      {/* roteiro */}
      <section className="flex min-h-[28rem] flex-col rounded-xl border border-borda bg-painel">
        <div className="flex flex-wrap items-center gap-2 border-b border-borda p-3">
          <h2 className="text-sm font-semibold">Roteiro</h2>
          {r && <span className="text-xs text-zinc-500">{r.blocos} bloco(s) · {r.segundos}s{r.incompletos ? ` · ${r.incompletos} com [colchetes] a preencher` : ""}</span>}
        </div>
        <div className="flex-1 overflow-y-auto p-4" style={{ maxHeight: "60vh" }}>
          {conversa?.roteiro ? <pre id="rot-previa" className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-zinc-200">{conversa.roteiro}</pre> : <p className="text-sm text-zinc-500">O roteiro aparece aqui assim que o roteirista tiver o que precisa. Cada ajuste que você pedir atualiza esta versão.</p>}
        </div>
        <div className="space-y-2 border-t border-borda p-3">
          {aviso && <p className="break-all text-[11px] text-emerald-300">{aviso}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button id="rot-criar" disabled={pend || !conversa?.roteiro} onClick={() => salvar(true)} className="rounded-lg bg-destaque px-4 py-2 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40">Criar episódio com este roteiro →</button>
            <button id="rot-salvar" disabled={pend || !conversa?.roteiro} onClick={() => salvar(false)} className="rounded-lg border border-borda px-4 py-2 text-sm hover:bg-white/5 disabled:opacity-40">Só salvar</button>
          </div>
          <p className="text-[11px] text-zinc-600">O arquivo .md é salvo em workspace/roteiros do projeto. No próximo passo você escolhe o vídeo bruto.</p>
        </div>
      </section>
    </div>
  );
}
