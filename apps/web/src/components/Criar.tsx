"use client";
import Link from "next/link";
import type { EdicaoAoVivo as Edicao } from "@videos-studio/core";
import { useEffect, useState, useTransition } from "react";
import { EdicaoAoVivo } from "./EdicaoAoVivo";
import { criarVideoAction, finalizarAction, pedirMudancaAction, retomarAction } from "@/app/actions-criar";

interface Progresso { aoVivo: Edicao | null; dicas: string[]; titulo: string; etapas: Record<string, string>; tarefa: { rodando: boolean; erro: boolean; log: string } }
interface Render { rodando: boolean; concluido: boolean; erro: boolean }

const botao = "rounded-xl bg-destaque px-6 py-3 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40";

function Envio({ tipo, titulo, dica, valor, aoMudar, aoOcupar }: { tipo: "video" | "referencia"; titulo: string; dica: string; valor: string; aoMudar: (v: string) => void; aoOcupar: (v: boolean) => void }) {
  const [nome, setNome] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const enviar = async (lista?: FileList | null) => {
    const arquivos = [...(lista ?? [])].slice(0, tipo === "video" ? 50 : 1);
    if (!arquivos.length) return;
    const rotulo = arquivos.length > 1 ? `${arquivos.length} gravações` : arquivos[0].name;
    const lote = arquivos.length > 1 ? `t${Date.now().toString(36)}` : "";
    setErro(""); setNome(rotulo); setEnviando(true); aoOcupar(true); aoMudar("");
    try {
      let caminho = "";
      for (const f of arquivos) {
        const r = await (await fetch(`/api/enviar?tipo=${tipo}&lote=${lote}&nome=${encodeURIComponent(f.name)}`, { method: "PUT", body: f })).json();
        if (r.erro) throw new Error(r.erro);
        caminho = r.caminho;
      }
      aoMudar(caminho);
    } catch (e) { setErro(e instanceof Error && e.message ? e.message : "O envio falhou. Tente de novo."); }
    setEnviando(false); aoOcupar(false);
  };
  return (
    <div>
      <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); enviar(e.dataTransfer.files); }} className={`flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center ${valor ? "border-emerald-500/50 bg-emerald-500/5" : "border-borda bg-painel hover:border-destaque"}`}>
        <span className="text-3xl">{valor ? "✓" : tipo === "video" ? "🎬" : "✨"}</span>
        <span className="mt-2 text-base font-semibold">{titulo}</span>
        <span className="mt-1 max-w-full break-words text-xs text-zinc-500">{enviando ? `Enviando ${nome}…` : valor ? nome : dica}</span>
        <input type="file" accept="video/*,.mkv" multiple={tipo === "video"} className="sr-only" onChange={(e) => enviar(e.target.files)} />
      </label>
      {erro && <p className="mt-1 text-xs text-red-400">{erro}</p>}
    </div>
  );
}

export function Criar({ estilos, estiloInicial = "" }: { estilos: { id: string; nome: string }[]; estiloInicial?: string }) {
  const [video, setVideo] = useState("");
  const [arquivo, setArquivo] = useState("");
  const [link, setLink] = useState("");
  const [estilo, setEstilo] = useState(estiloInicial);
  const [enviando, setEnviando] = useState(0);
  const [slug, setSlug] = useState("");
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const ocupar = (v: boolean) => setEnviando((n) => n + (v ? 1 : -1));

  // o endereço guarda o vídeo em andamento: recarregar a página não perde o acompanhamento
  useEffect(() => setSlug(new URLSearchParams(window.location.search).get("video") ?? ""), []);
  if (slug) return <Resultado slug={slug} />;

  const referencia = arquivo || link.trim();
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Envio tipo="video" titulo="1. Seu vídeo" dica="Clique ou arraste o que você gravou (pode ser mais de um)" valor={video} aoMudar={setVideo} aoOcupar={ocupar} />
        <div className="space-y-2">
          <Envio tipo="referencia" titulo="2. Vídeo de referência" dica="Um vídeo editado do jeito que você quer" valor={arquivo} aoMudar={setArquivo} aoOcupar={ocupar} />
          <input value={link} onChange={(e) => setLink(e.target.value)} disabled={!!arquivo} placeholder="ou cole o link (Instagram, YouTube, TikTok)" aria-label="Link da referência" className="w-full rounded-lg border border-borda bg-fundo px-3 py-2 text-sm outline-none focus:border-destaque disabled:opacity-40" />
          {estilos.length > 0 && !referencia && (
            <select value={estilo} onChange={(e) => setEstilo(e.target.value)} aria-label="Estilo salvo" className="w-full rounded-lg border border-borda bg-fundo px-3 py-2 text-sm">
              <option value="">ou use um estilo já salvo…</option>
              {estilos.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
            </select>
          )}
        </div>
      </div>
      {erro && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{erro}</p>}
      <button type="button" className={`${botao} w-full`} disabled={pendente || enviando > 0 || !video || (!referencia && !estilo)} onClick={() => iniciar(async () => {
        setErro("");
        const r = await criarVideoAction({ video, referencia, estilo: referencia ? "" : estilo });
        if ("erro" in r) return setErro(r.erro);
        window.history.replaceState(null, "", `?video=${r.slug}`);
        setSlug(r.slug);
      })}>
        {pendente ? "Começando…" : "Editar meu vídeo"}
      </button>
      <p className="text-center text-xs text-zinc-600">
        O estilo é salvo sozinho. <Link href="/episodios/novo/avancado" className="underline hover:text-zinc-300">Modo avançado (com roteiro)</Link>
      </p>
    </div>
  );
}

function Resultado({ slug }: { slug: string }) {
  const [p, setP] = useState<Progresso | null>(null);
  const [passo, setPasso] = useState("Começando");
  const [render, setRender] = useState<Render | null>(null);
  const [pedido, setPedido] = useState("");
  const [aviso, setAviso] = useState("");
  const [versao, setVersao] = useState(0);
  const [assistindo, setAssistindo] = useState(false);
  const [viuTudo, setViuTudo] = useState(false);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    let vivo = true;
    let eraRodando = false;
    const ler = async () => {
      try {
        const r = await fetch(`/api/episodio/${slug}/progresso`, { cache: "no-store" });
        if (!vivo || !r.ok) return;
        const novo: Progresso = await r.json();
        setP(novo);
        if (novo.tarefa.rodando && novo.etapas.previa !== "concluida") setAssistindo(true);
        const marcas = novo.tarefa.log.match(/PASSO: .+/g);
        if (marcas) setPasso(marcas[marcas.length - 1].slice(7));
        if (eraRodando && !novo.tarefa.rodando) setVersao((v) => v + 1);
        eraRodando = novo.tarefa.rodando;
        const f: Render = await (await fetch(`/api/render/${slug}`, { cache: "no-store" })).json();
        if (vivo) setRender(f);
      } catch {}
    };
    ler();
    const t = setInterval(ler, 2000);
    return () => { vivo = false; clearInterval(t); };
  }, [slug]);

  const novo = () => window.location.assign("/episodios/novo");
  if (!p) return <p className="text-sm text-zinc-500">Carregando…</p>;
  const pronto = !p.tarefa.rodando && p.etapas.previa === "concluida";

  // quem acompanhou a edição vê o replay até o fim antes de ir para o vídeo pronto
  if (p.tarefa.rodando || (assistindo && pronto && !viuTudo && p.aoVivo && "edicao" in p.aoVivo))
    return <EdicaoAoVivo slug={slug} passo={passo} dados={p.aoVivo} pronto={pronto} aoTerminar={() => setViuTudo(true)} />;

  if (!pronto)
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-200">
        <p className="font-semibold">Não consegui terminar o vídeo.</p>
        <details className="mt-2 text-xs"><summary className="cursor-pointer">Ver detalhes</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap">{p.tarefa.log}</pre></details>
        <div className="mt-4 flex items-center gap-4">
          <button type="button" disabled={pendente} onClick={() => iniciar(async () => { const r = await retomarAction(slug); if (r.erro) setAviso(r.erro); })} className={botao}>Tentar de novo</button>
          <button type="button" onClick={novo} className="text-xs underline">Começar outro</button>
        </div>
        {aviso && <p className="mt-2">{aviso}</p>}
      </div>
    );

  const final = render?.concluido && !render.rodando;
  return (
    <div className="space-y-4">
      <video key={`${final}-${versao}`} controls playsInline className="mx-auto max-h-[65vh] rounded-2xl bg-black" src={`/api/arquivo/${slug}/${slug}-${final ? "final" : "previa"}.mp4?v=${versao}`} />
      {final ? (
        <a href={`/api/arquivo/${slug}/${slug}-final.mp4`} download className={`${botao} block text-center`}>Baixar vídeo</a>
      ) : (
        <button type="button" disabled={pendente || render?.rodando} onClick={() => iniciar(async () => { setAviso(""); const r = await finalizarAction(slug); if (r.erro) setAviso(r.erro); })} className={`${botao} w-full`}>
          {render?.rodando ? "Gerando o vídeo final…" : "Ficou bom: gerar vídeo final"}
        </button>
      )}
      {render?.erro && !render.rodando && <p className="text-sm text-red-400">O vídeo final falhou. Tente de novo.</p>}
      <div className="flex gap-2">
        <input value={pedido} onChange={(e) => setPedido(e.target.value)} disabled={pendente || render?.rodando} placeholder="Quer mudar algo? Ex.: texto maior" aria-label="O que mudar" className="min-w-0 flex-1 rounded-lg border border-borda bg-fundo px-3 py-2 text-sm outline-none focus:border-destaque" />
        <button type="button" disabled={pendente || render?.rodando || !pedido.trim()} onClick={() => iniciar(async () => { setAviso(""); const r = await pedirMudancaAction(slug, pedido); setAviso(r.erro ?? r.resumo ?? ""); if (!r.erro) setPedido(""); })} className="rounded-lg border border-borda px-4 text-sm hover:border-destaque disabled:opacity-40">{pendente ? "…" : "Mudar"}</button>
      </div>
      {aviso && <p role="status" className="text-sm text-zinc-300">{aviso}</p>}
      {p.dicas.length > 0 && (
        <div className="rounded-xl border border-borda bg-painel p-4">
          <p className="text-sm font-semibold">Para o próximo vídeo ficar melhor</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-400">{p.dicas.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
      )}
      <div className="flex justify-between text-xs text-zinc-500">
        <button type="button" onClick={novo} className="underline hover:text-zinc-300">Fazer outro vídeo</button>
        <Link href={`/episodio/${slug}`} className="underline hover:text-zinc-300">Ajustar no editor</Link>
      </div>
    </div>
  );
}
