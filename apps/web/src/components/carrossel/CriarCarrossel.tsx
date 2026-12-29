"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import type { Carrossel, OpcoesHtml } from "@videos-studio/core/carrossel";
import { abrirCarrosselAction, baixarCarrosselAction, criarCarrosselAction, mudarCarrosselAction, trocarGanchoAction } from "@/app/actions-criar-carrossel";
import { opcoesWeb, PreviaSlide } from "./PreviaSlide";

type Pronto = { c: Carrossel; cores: OpcoesHtml["estilo"]["cores"] };
const botao = "rounded-xl bg-destaque px-6 py-3 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40";
const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2 text-sm outline-none focus:border-destaque";

export function CriarCarrossel({ estilos }: { estilos: { id: string; nome: string }[] }) {
  const [exemplos, setExemplos] = useState<string[]>([]);
  const [estiloId, setEstiloId] = useState("");
  const [assunto, setAssunto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [atual, setAtual] = useState<Pronto | null>(null);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("carrossel");
    if (slug) abrirCarrosselAction(slug).then((r) => ("erro" in r ? setErro(r.erro) : setAtual(r)));
  }, []);

  const enviar = async (lista: FileList | null) => {
    const arquivos = [...(lista ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, 10);
    if (!arquivos.length) return;
    setErro(""); setEnviando(true); setExemplos([]);
    try {
      const caminhos: string[] = [];
      for (const f of arquivos) {
        const r = await (await fetch(`/api/enviar?tipo=exemplo&nome=${encodeURIComponent(f.name)}`, { method: "PUT", body: f })).json();
        if (r.erro) throw new Error(r.erro);
        caminhos.push(r.caminho);
      }
      setExemplos(caminhos);
    } catch (e) { setErro(e instanceof Error && e.message ? e.message : "O envio falhou."); }
    setEnviando(false);
  };

  if (atual) return <Resultado atual={atual} aoMudar={setAtual} />;
  return (
    <div className="space-y-4">
      <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); enviar(e.dataTransfer.files); }} className={`flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center ${exemplos.length ? "border-emerald-500/50 bg-emerald-500/5" : "border-borda bg-painel hover:border-destaque"}`}>
        <span className="text-3xl">{exemplos.length ? "✓" : "🖼️"}</span>
        <span className="mt-2 text-base font-semibold">1. Carrossel de exemplo</span>
        <span className="mt-1 text-xs text-zinc-500">{enviando ? "Enviando…" : exemplos.length ? `${exemplos.length} imagem(ns)` : "Clique ou arraste as imagens do carrossel que você quer copiar"}</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(e) => enviar(e.target.files)} />
      </label>
      {estilos.length > 0 && !exemplos.length && (
        <select value={estiloId} onChange={(e) => setEstiloId(e.target.value)} aria-label="Estilo salvo" className={campo}>
          <option value="">ou use um estilo já salvo…</option>
          {estilos.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
      )}
      <div>
        <label htmlFor="assunto" className="text-sm font-semibold">2. Sobre o que é o carrossel?</label>
        <textarea id="assunto" value={assunto} onChange={(e) => setAssunto(e.target.value)} rows={4} placeholder="Ex.: o problema de quem responde cliente no WhatsApp o dia inteiro e não vende" className={`${campo} mt-1`} />
      </div>
      {erro && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{erro}</p>}
      <button type="button" className={`${botao} w-full`} disabled={pendente || enviando || !assunto.trim() || (!exemplos.length && !estiloId)} onClick={() => iniciar(async () => {
        setErro("");
        const r = await criarCarrosselAction({ assunto, exemplos, estiloId });
        if ("erro" in r) return setErro(r.erro);
        window.history.replaceState(null, "", `?carrossel=${r.c.slug}`);
        setAtual(r);
      })}>
        {pendente ? "Criando… leva um ou dois minutos" : "Criar carrossel"}
      </button>
      <p className="text-center text-xs text-zinc-600">O gancho, a contradição e a chamada final são escritos para você. O estilo é salvo sozinho.</p>
    </div>
  );
}

function Resultado({ atual: { c, cores }, aoMudar }: { atual: Pronto; aoMudar: (p: Pronto) => void }) {
  const [pedido, setPedido] = useState("");
  const [erro, setErro] = useState("");
  const [arquivos, setArquivos] = useState<string[]>([]);
  const [pendente, iniciar] = useTransition();
  const opcoes = opcoesWeb({ cores });
  const aplicar = (fn: () => Promise<{ erro: string } | Pronto>) => iniciar(async () => {
    setErro(""); setArquivos([]);
    const r = await fn();
    if ("erro" in r) setErro(r.erro); else { aoMudar(r); setPedido(""); }
  });

  return (
    <div className="space-y-4">
      <div className="flex gap-3 overflow-x-auto pb-3">
        {c.slides.map((_, i) => <PreviaSlide key={i} c={c} indice={i} largura={240} opcoes={opcoes} />)}
      </div>
      {!!c.ganchos?.length && (
        <div>
          <p className="text-xs text-zinc-500">Gancho da capa (clique para trocar)</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {c.ganchos.map((g) => (
              <button key={g} type="button" disabled={pendente} aria-pressed={c.slides[0]?.titulo === g} onClick={() => aplicar(() => trocarGanchoAction(c.slug, g))} className={`rounded-full border px-3 py-1.5 text-xs ${c.slides[0]?.titulo === g ? "border-destaque bg-destaque/10" : "border-borda hover:bg-white/5"}`}>{g.replace(/\*\*/g, "")}</button>
            ))}
          </div>
        </div>
      )}
      <button type="button" disabled={pendente} className={`${botao} w-full`} onClick={() => iniciar(async () => { setErro(""); const r = await baixarCarrosselAction(c.slug); if ("erro" in r) setErro(r.erro); else setArquivos(r.arquivos); })}>
        {pendente ? "Um instante…" : "Ficou bom: baixar"}
      </button>
      {arquivos.length > 0 && (
        <div className="flex flex-wrap gap-3 text-sm">
          {arquivos.map((n) => <a key={n} download href={`/api/carrossel/${c.slug}/${n}`} className="text-destaque underline">{n.endsWith(".pdf") ? "PDF completo" : n}</a>)}
        </div>
      )}
      <div className="flex gap-2">
        <input value={pedido} onChange={(e) => setPedido(e.target.value)} disabled={pendente} placeholder="Quer mudar algo? Ex.: mais direto" aria-label="O que mudar" className={`${campo} min-w-0 flex-1`} />
        <button type="button" disabled={pendente || !pedido.trim()} onClick={() => aplicar(() => mudarCarrosselAction(c.slug, pedido))} className="rounded-lg border border-borda px-4 text-sm hover:border-destaque disabled:opacity-40">Mudar</button>
      </div>
      {erro && <p className="text-sm text-red-400">{erro}</p>}
      <div className="flex justify-between text-xs text-zinc-500">
        <button type="button" onClick={() => window.location.assign("/carrosseis/novo")} className="underline hover:text-zinc-300">Fazer outro</button>
        <Link href={`/carrosseis/${c.slug}`} className="underline hover:text-zinc-300">Ajustar no editor</Link>
      </div>
    </div>
  );
}
