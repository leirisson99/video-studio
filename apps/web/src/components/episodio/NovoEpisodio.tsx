"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import type { Etapa } from "@videos-studio/core";
import { iniciarEpisodioAction } from "@/app/actions-novo-episodio";
import { Videomaker } from "./Videomaker";

interface Props {
  /** Roteiro já escolhido (vindo do Roteirista). */
  roteiroInicial?: string;
  /** Estilo já escolhido (vindo de Estilos → Copiar estilo). */
  estiloInicial?: string;
  roteiros: { nome: string; caminho: string }[];
  brutos: { nome: string; caminho: string; tamanho: number }[];
  estilos: { id: string; nome: string; resumo: string; ativo: boolean }[];
}
type Status = "pendente" | "em_andamento" | "concluida" | "erro";
interface Progresso { visual: { estilo: string; itens: string[] } | null; titulo: string; etapas: Record<Etapa, Status>; aprovado: boolean; tarefa: { rodando: boolean; concluida: boolean; erro: boolean; log: string } }

const PASSOS: { etapa: Etapa; rotulo: string; ajuda: string }[] = [
  { etapa: "transcricao", rotulo: "Transcrever o bruto", ajuda: "Whisper local, palavra por palavra" },
  { etapa: "plano", rotulo: "Plano de cortes", ajuda: "o Claude escolhe o melhor take e tira silêncios, erros e repetições" },
  { etapa: "legendas", rotulo: "Legendas", ajuda: "a partir do que você falou" },
  { etapa: "projeto", rotulo: "Montar o vídeo", ajuda: "cortes, áudio, texto na tela e efeitos" },
  { etapa: "capa", rotulo: "Capa", ajuda: "o melhor frame, com o texto do roteiro" },
  { etapa: "previa", rotulo: "Prévia", ajuda: "vídeo em baixa qualidade para você conferir" },
];

const campo = "w-full rounded-lg border border-borda bg-fundo px-3 py-2 text-sm outline-none focus:border-destaque";
const mb = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.ceil(b / 1e6)} MB`);

interface ApiDesktop { escolher: (tipo: "roteiro" | "video" | "pasta") => Promise<string | null>; caminhoDoArquivo: (f: File) => string }
declare global { interface Window { videosStudioDesktop?: ApiDesktop } }

const nomeDe = (c: string) => c.split(/[\\/]/).filter(Boolean).pop() ?? c;
const pastaDe = (c: string) => c.split(/[\\/]/).slice(0, -1).join("/") || "/";

/** Escolha de arquivo por clique (janela nativa do app desktop) ou arraste; no navegador, lista da biblioteca ou caminho digitado. */
function Escolha({ rotulo, tipo, itens, valor, aoMudar, ajuda, extensoes, manual }: { rotulo: string; tipo: "roteiro" | "bruto"; itens: { nome: string; caminho: string; extra?: string }[]; valor: string; aoMudar: (v: string) => void; ajuda: string; extensoes: RegExp; manual: string }) {
  const [desktop, setDesktop] = useState(false);
  const [mais, setMais] = useState(false);
  const [sobre, setSobre] = useState(false);
  const [aviso, setAviso] = useState("");
  useEffect(() => setDesktop(!!window.videosStudioDesktop), []);

  const escolher = async (t: "roteiro" | "video" | "pasta") => {
    const c = await window.videosStudioDesktop?.escolher(t);
    if (c) { setAviso(""); aoMudar(c); }
  };
  const soltar = (e: React.DragEvent) => {
    e.preventDefault();
    setSobre(false);
    const f = e.dataTransfer.files[0];
    const api = window.videosStudioDesktop;
    if (!f || !api) return;
    const c = api.caminhoDoArquivo(f);
    const ext = /\.[^./\\]+$/.test(c);
    if (ext && !extensoes.test(c)) return setAviso(tipo === "roteiro" ? "Esse arquivo não parece um roteiro (.md ou .txt)." : "Esse arquivo não parece um vídeo (mp4, mov, webm ou mkv).");
    setAviso("");
    aoMudar(c);
  };
  const pasta = valor && !extensoes.test(valor);

  return (
    <div>
      <label className="text-xs font-medium text-zinc-300">{rotulo}</label>
      <div
        role={desktop ? "button" : undefined}
        tabIndex={desktop ? 0 : undefined}
        onClick={() => desktop && escolher(tipo === "roteiro" ? "roteiro" : "video")}
        onKeyDown={(e) => desktop && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), escolher(tipo === "roteiro" ? "roteiro" : "video"))}
        onDragOver={(e) => { if (desktop) { e.preventDefault(); setSobre(true); } }}
        onDragLeave={() => setSobre(false)}
        onDrop={soltar}
        className={`mt-1 flex min-h-24 items-center gap-3 rounded-xl border-2 border-dashed px-4 py-3 transition ${valor ? "border-emerald-500/40 bg-emerald-500/5" : sobre ? "border-destaque bg-destaque/10" : "border-borda bg-painel"} ${desktop ? "cursor-pointer hover:border-destaque" : ""}`}
      >
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg text-lg ${valor ? "bg-emerald-500/20 text-emerald-300" : "bg-white/5 text-zinc-400"}`}>{valor ? "✓" : tipo === "roteiro" ? "📄" : "🎬"}</span>
        <div className="min-w-0 flex-1">
          {valor ? (
            <>
              <p className="truncate text-sm font-semibold">{nomeDe(valor)}{pasta ? "/ (pasta com takes)" : ""}</p>
              <p className="truncate text-[11px] text-zinc-500">{pastaDe(valor)}</p>
            </>
          ) : desktop ? (
            <>
              <p className="text-sm font-semibold">Clique para escolher {tipo === "roteiro" ? "o roteiro" : "o vídeo"}</p>
              <p className="text-[11px] text-zinc-500">ou arraste o arquivo para cá</p>
            </>
          ) : (
            <p className="text-sm text-zinc-400">Escolha na lista ou digite o caminho abaixo.</p>
          )}
        </div>
        {valor && (
          <button type="button" onClick={(e) => { e.stopPropagation(); aoMudar(""); }} className="shrink-0 rounded-md px-2 py-1 text-xs text-zinc-400 hover:bg-white/10 hover:text-zinc-100">Remover</button>
        )}
      </div>
      {aviso && <p className="mt-1 text-[11px] text-red-300">{aviso}</p>}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-500">
        {desktop && tipo === "bruto" && <button type="button" onClick={() => escolher("pasta")} className="text-destaque hover:underline">Escolher pasta com vários takes</button>}
        <button type="button" onClick={() => setMais((m) => !m)} className="hover:text-zinc-300">{mais ? "Ocultar outras opções" : itens.length ? "Escolher da biblioteca ou digitar o caminho" : "Digitar o caminho"}</button>
      </div>
      {(mais || !desktop) && (
        <div className="mt-2 space-y-2">
          {itens.length > 0 && (
            <select value={itens.some((i) => i.caminho === valor) ? valor : ""} onChange={(e) => aoMudar(e.target.value)} className={campo}>
              <option value="">Da biblioteca…</option>
              {itens.map((i) => <option key={i.caminho} value={i.caminho}>{i.nome}{i.extra ? ` · ${i.extra}` : ""}</option>)}
            </select>
          )}
          <input value={valor} onChange={(e) => aoMudar(e.target.value)} placeholder={manual} className={`${campo} font-mono`} />
        </div>
      )}
      <p className="mt-1 text-[11px] text-zinc-600">{ajuda}</p>
    </div>
  );
}

export function NovoEpisodio({ roteiros, brutos, estilos, roteiroInicial = "", estiloInicial }: Props) {
  const [roteiro, setRoteiro] = useState(roteiroInicial);
  const [bruto, setBruto] = useState("");
  const [estilo, setEstilo] = useState<string | null>(estiloInicial ?? estilos.find((e) => e.ativo)?.id ?? null);
  const [formato, setFormato] = useState<"retrato" | "paisagem" | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [pend, iniciar] = useTransition();

  if (slug) return <Andamento slug={slug} />;
  return (
    <div className="space-y-6">
      <div className="grid gap-5 md:grid-cols-2">
        <Escolha rotulo="1. Roteiro" tipo="roteiro" extensoes={/\.(md|txt)$/i} itens={roteiros} valor={roteiro} aoMudar={setRoteiro} manual="/caminho/para/Roteiro 1.md" ajuda="Arquivo .md (ou .txt) com os blocos do roteiro." />
        <Escolha rotulo="2. Vídeo bruto" tipo="bruto" extensoes={/\.(mp4|mov|webm|mkv)$/i} itens={brutos.map((b) => ({ nome: b.nome, caminho: b.caminho, extra: b.tamanho ? mb(b.tamanho) : undefined }))} valor={bruto} aoMudar={setBruto} manual="/caminho/para/gravacao.mp4 ou /pasta/com/takes" ajuda="O original nunca é alterado; o app trabalha numa cópia." />
      </div>

      <section>
        <h2 className="text-xs font-medium text-zinc-300">3. Estilo de edição</h2>
        <p className="mt-0.5 text-[11px] text-zinc-600">O ritmo e o jeito do estilo escolhido orientam os cortes. O estilo também ajusta o visual deste episódio (legendas, texto da tela, cor de destaque e efeitos). Suas Configurações não mudam. Escolher aqui deixa o estilo ativo (só um por vez); na primeira vez, gerar o visual leva uns 15 s.</p>
        <div className="mt-2 grid gap-2 md:grid-cols-3">
          {[{ id: null as string | null, nome: "Sem estilo de referência", resumo: "Edição padrão da série." }, ...estilos].map((e) => (
            <button key={e.id ?? "nenhum"} type="button" aria-pressed={estilo === e.id} onClick={() => setEstilo(e.id)} className={`rounded-xl border p-3 text-left transition ${estilo === e.id ? "border-destaque bg-destaque/10" : "border-borda bg-painel hover:bg-white/5"}`}>
              <span className="flex items-center gap-2 text-sm font-semibold">{estilo === e.id && <span className="text-destaque">✓</span>}{e.nome}</span>
              {e.resumo && <span className="mt-1 block text-xs text-zinc-500">{e.resumo}</span>}
            </button>
          ))}
        </div>
        {estilos.length === 0 && <p className="mt-2 text-xs text-zinc-500">Você ainda não tem estilos. Crie um a partir de um vídeo de referência na aba <Link href="/estilos" className="text-destaque underline">Estilos</Link>.</p>}
      </section>

      <section>
        <h2 className="text-xs font-medium text-zinc-300">Formato do vídeo</h2>
        <p className="mt-0.5 text-[11px] text-zinc-600">Retrato 9:16 é o de Reels e Shorts. Paisagem 16:9 deixa a câmera de um lado e o conteúdo (gravação de tela, prints) do outro. Se não escolher, vale o retrato e o Claude sugere depois, no editor. A escolha é sempre sua.</p>
        <div className="mt-2 grid gap-2 md:grid-cols-3">
          {[{ id: null, nome: "Decidir depois", resumo: "Retrato por enquanto; veja a sugestão no editor." }, { id: "retrato" as const, nome: "Retrato 9:16", resumo: "Câmera em tela cheia." }, { id: "paisagem" as const, nome: "Paisagem 16:9", resumo: "Câmera e conteúdo lado a lado." }].map((o) => (
            <button key={o.id ?? "depois"} type="button" id={`ne-formato-${o.id ?? "depois"}`} aria-pressed={formato === o.id} onClick={() => setFormato(o.id)} className={`rounded-xl border p-3 text-left transition ${formato === o.id ? "border-destaque bg-destaque/10" : "border-borda bg-painel hover:bg-white/5"}`}>
              <span className="flex items-center gap-2 text-sm font-semibold">{formato === o.id && <span className="text-destaque">✓</span>}{o.nome}</span>
              <span className="mt-0.5 block text-[11px] text-zinc-500">{o.resumo}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xs font-medium text-zinc-300">4. Converse com o videomaker <span className="text-zinc-500">(recomendado)</span></h2>
        <p className="mt-0.5 text-[11px] text-zinc-600">Antes de editar, o Claude pergunta o que você quer deste vídeo (intuito, público, tom, ritmo, referências). Se você aceitar o briefing, ele orienta os cortes e o visual deste episódio. Sem aceite, nada muda. Pode pular.</p>
        <div className="mt-2">
          {roteiro.trim() ? <Videomaker slug="" pendente={false} roteiro={roteiro} /> : <p className="rounded-lg border border-dashed border-borda p-4 text-xs text-zinc-500">Escolha o roteiro acima para conversar sobre ele.</p>}
        </div>
      </section>

      {erro && <p id="ne-erro" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{erro}</p>}
      <div className="flex items-center gap-4">
        <button id="ne-iniciar" disabled={pend || !roteiro.trim() || !bruto.trim()} onClick={() => iniciar(async () => { setErro(""); const r = await iniciarEpisodioAction({ roteiro, bruto, estilo, formato }); if ("erro" in r) setErro(r.erro); else setSlug(r.slug); })} className="rounded-lg bg-destaque px-6 py-2.5 text-sm font-bold text-black hover:brightness-110 disabled:opacity-40">
          {pend ? "Iniciando…" : "Editar automaticamente"}
        </button>
        <p className="text-xs text-zinc-500">Vai até a prévia. A aprovação e o render final continuam sendo seus.</p>
      </div>
    </div>
  );
}

function Andamento({ slug }: { slug: string }) {
  const [p, setP] = useState<Progresso | null>(null);
  useEffect(() => {
    let vivo = true;
    const ler = async () => {
      try {
        const r = await fetch(`/api/episodio/${slug}/progresso`, { cache: "no-store" });
        if (vivo && r.ok) setP(await r.json());
      } catch {}
    };
    ler();
    const t = setInterval(ler, 2000);
    return () => { vivo = false; clearInterval(t); };
  }, [slug]);

  const rodando = !p || p.tarefa.rodando;
  const parou = p && !p.tarefa.rodando && PASSOS.some((s) => p.etapas[s.etapa] !== "concluida");
  const pronto = p && PASSOS.every((s) => p.etapas[s.etapa] === "concluida");
  const atual = p ? PASSOS.find((s) => p.etapas[s.etapa] !== "concluida")?.etapa : undefined;
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-borda bg-painel p-5">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-semibold">{p?.titulo ?? slug}</h2>
          <span id="ne-estado" className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${pronto ? "bg-emerald-500/15 text-emerald-300" : parou ? "bg-red-500/15 text-red-300" : "bg-destaque/15 text-destaque"}`}>{pronto ? "Prévia pronta" : parou ? "Parou" : "Editando…"}</span>
        </div>
        <ol className="mt-4 space-y-2">
          {PASSOS.map((s) => {
            const st: Status = p?.etapas[s.etapa] ?? "pendente";
            const emCurso = rodando && s.etapa === atual;
            const falhou = !rodando && s.etapa === atual && !pronto;
            return (
              <li key={s.etapa} className="flex items-center gap-3 text-sm">
                <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${st === "concluida" ? "bg-emerald-500 text-black" : falhou ? "bg-red-500 text-black" : emCurso ? "bg-destaque text-black" : "bg-white/10 text-zinc-500"}`}>
                  {st === "concluida" ? "✓" : falhou ? "!" : emCurso ? <span className="inline-block size-3 animate-spin rounded-full border-2 border-black border-t-transparent" /> : "·"}
                </span>
                <span className={st === "concluida" ? "text-zinc-300" : emCurso ? "font-medium text-zinc-100" : "text-zinc-500"}>{s.rotulo}</span>
                <span className="text-xs text-zinc-600">{s.ajuda}</span>
              </li>
            );
          })}
        </ol>
        {p?.visual && (
          <div id="ne-visual" className="mt-4 rounded-lg bg-white/[0.03] p-3 text-xs text-zinc-400">
            <p className="font-medium text-zinc-300">Visual do estilo “{p.visual.estilo}” aplicado neste episódio</p>
            {p.visual.itens.length ? <ul className="mt-1 list-disc space-y-0.5 pl-4">{p.visual.itens.map((i) => <li key={i}>{i}</li>)}</ul> : <p className="mt-1">O estilo não pediu mudanças visuais: valem as suas Configurações.</p>}
          </div>
        )}
        {pronto && (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link id="ne-abrir" href={`/episodio/${slug}`} className="rounded-lg bg-destaque px-5 py-2 text-sm font-bold text-black hover:brightness-110">Abrir no editor</Link>
            <p className="text-xs text-zinc-500">Confira a prévia. Para refinar, use “Pedir ao Claude” no editor. Depois você aprova e renderiza.</p>
          </div>
        )}
        {parou && p && (
          <div className="mt-4 rounded-lg bg-red-500/10 p-3 text-xs text-red-200">
            <p className="font-medium">O processo parou antes de terminar.</p>
            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-[11px] text-red-300/80">{p.tarefa.log}</pre>
            <p className="mt-2">Corrija o problema e inicie de novo: o que já foi feito é aproveitado.</p>
          </div>
        )}
      </div>
      {rodando && p?.tarefa.log && <pre className="max-h-40 overflow-auto rounded-lg bg-black/50 p-3 text-[11px] text-zinc-500">{p.tarefa.log}</pre>}
    </div>
  );
}
