"use client";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { ajustarTrecho, desfazerEdicaoDeCortes, dividirTrecho, refazerEdicaoDeCortes, removerTrecho } from "@/app/actions";
import type { DadosTimeline } from "@/lib/linhaDoTempo";
import { AbasEsquerda } from "./editor/AbasEsquerda";
import { Icone } from "./editor/Icones";
import { Monitor, timecode } from "./editor/Monitor";
import { PainelSons } from "./editor/PainelSons";
import { volumeLinear, type DadosSons } from "./editor/tiposSom";
import { TopoEditor } from "./editor/TopoEditor";
import { EditorDeCorte } from "./EditorDeCorte";
import { PedirAoClaude } from "./editor/PedirAoClaude";
import { Timeline, type Selecao } from "./Timeline";

export interface Historico { desfazer: number; refazer: number; proximoDesfazer?: string; proximoRefazer?: string }
export interface Midia { rotulo: string; url: string; tipo: "video" | "imagem" }

const ZOOMS = [10, 14, 20, 26, 36, 52, 80];

const Cartao = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <section className={`min-h-0 overflow-hidden rounded-xl border border-white/5 bg-[#18181b] ${className}`}>{children}</section>
);

function Botao({ icone, rotulo, aoClicar, desligado, titulo, perigo }: { icone: string; rotulo?: string; aoClicar: () => void; desligado?: boolean; titulo: string; perigo?: boolean }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      disabled={desligado}
      title={titulo}
      aria-label={titulo}
      className={`flex h-7 items-center gap-1.5 rounded-md px-2 text-xs transition disabled:opacity-30 ${perigo ? "text-red-300 hover:bg-red-500/15" : "text-zinc-300 hover:bg-white/10"}`}
    >
      {Icone[icone]({ className: "size-4" })}
      {rotulo}
    </button>
  );
}

/**
 * Janela de editor no estilo dos editores de vídeo: painéis em cartões (plano/mídia | monitor | detalhes),
 * barra de ferramentas e linha do tempo com miniaturas e onda de áudio embaixo.
 */
export function Estudio(p: {
  slug: string;
  titulo: string;
  etapas: ReactNode;
  exportar: ReactNode;
  aguardando: boolean;
  plano: ReactNode;
  midias: Midia[];
  dados: DadosTimeline;
  videoAtual: boolean;
  historico: Historico;
  quadros?: string;
  onda?: string;
  sons: DadosSons;
  camadas: ReactNode;
  formato: ReactNode;
  /** Rótulo do quadro no monitor (ex.: 9:16) */
  quadro: string;
  /** Faixa fixa embaixo (chat do videomaker). */
  rodape?: ReactNode;
}) {
  const { slug, dados, historico, midias, videoAtual } = p;
  const [aba, setAba] = useState(0);
  const [tempo, setTempo] = useState(0);
  const [duracaoVideo, setDuracaoVideo] = useState(0);
  const [tocando, setTocando] = useState(false);
  const [zoom, setZoom] = useState(3); // índice em ZOOMS
  const [efeitosAoVivo, setEfeitosAoVivo] = useState(true);
  const [selecao, setSelecao] = useState<Selecao>(null);
  const [erro, setErro] = useState<string>();
  const [ocupado, executar] = useTransition();
  const video = useRef<HTMLVideoElement>(null);

  const mudar = (fn: (slug: string) => Promise<{ erro?: string }>) => {
    setErro(undefined);
    executar(async () => setErro((await fn(slug)).erro));
  };
  const desfazer = () => historico.desfazer > 0 && !ocupado && mudar(desfazerEdicaoDeCortes);
  const refazer = () => historico.refazer > 0 && !ocupado && mudar(refazerEdicaoDeCortes);

  const corte = selecao ? dados.blocos.find((b) => b.nome === selecao.bloco)?.cortes[selecao.indice] ?? null : null;
  // o ponto de divisão vem da cabeça de reprodução, só se o vídeo mostrado é o do plano atual
  const noCorte = videoAtual && corte && tempo >= corte.inicio && tempo <= corte.fim ? corte.origemInicio + (tempo - corte.inicio) : undefined;
  const podeDividir = !!corte && noCorte !== undefined && noCorte > corte.origemInicio + 0.1 && noCorte < corte.origemFim - 0.1;

  const dividir = () => podeDividir && corte && !ocupado && mudar(() => dividirTrecho(slug, corte.bloco, corte.indice, Math.round(noCorte! * 1000) / 1000));
  const excluir = () => corte && !ocupado && mudar(() => removerTrecho(slug, corte.bloco, corte.indice));

  const alternar = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  };
  const buscar = (t: number) => {
    setTempo(t);
    if (video.current) video.current.currentTime = t;
  };

  // tempo suave durante a reprodução (o evento timeupdate é lento demais para a cabeça de reprodução)
  useEffect(() => {
    if (!tocando) return;
    let id = 0;
    let anterior = video.current?.currentTime ?? 0;
    const laco = () => {
      if (video.current) {
        const agora = video.current.currentTime;
        // efeitos: toca os que a cabeça de reprodução acabou de cruzar (só se o vídeo mostrado ainda não tem os efeitos misturados)
        if (p.sons.aoVivo && efeitosAoVivo && agora > anterior && agora - anterior < 0.5) {
          for (const c of p.sons.cues) if (c.tempo > anterior && c.tempo <= agora) { const a = new Audio(c.url); a.volume = volumeLinear(c.volumeDb); void a.play().catch(() => undefined); }
        }
        anterior = agora;
        setTempo(agora);
      }
      id = requestAnimationFrame(laco);
    };
    id = requestAnimationFrame(laco);
    return () => cancelAnimationFrame(id);
  }, [tocando, efeitosAoVivo, p.sons]);

  // atalhos: Espaço reproduz, S divide, Delete exclui, Ctrl+Z desfaz, Ctrl+Shift+Z / Ctrl+Y refaz (nunca dentro de um campo)
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, button, [contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (k === "z" && !e.shiftKey) { e.preventDefault(); desfazer(); }
        else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); refazer(); }
        return;
      }
      if (k === " ") { e.preventDefault(); alternar(); }
      else if (k === "s") dividir();
      else if (k === "delete" || k === "backspace") excluir();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  const atual = midias[aba];
  const duracao = atual?.tipo === "video" && duracaoVideo ? duracaoVideo : dados.duracao;
  const trechos = dados.blocos.reduce((n, b) => n + b.cortes.length, 0);

  return (
    <div className="flex h-[calc(100vh-3rem)] flex-col gap-1.5 bg-[#09090b] p-1.5">
      <TopoEditor titulo={p.titulo} etapas={p.etapas} exportar={p.exportar} aguardando={p.aguardando} />

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-1.5 lg:grid-cols-[19rem_minmax(0,1fr)_20rem]">
        <Cartao className="hidden lg:block"><AbasEsquerda plano={p.plano} dados={dados} aoBuscar={buscar} camadas={p.camadas} formato={p.formato} audio={<PainelSons slug={slug} sons={p.sons} tempo={tempo} aoBuscar={buscar} aoVivo={efeitosAoVivo} aoVivoLigado={setEfeitosAoVivo} />} /></Cartao>

        <Cartao>
          <Monitor
            midias={midias}
            aba={aba}
            aoAba={(i) => { setAba(i); setTocando(false); }}
            video={video}
            tempo={tempo}
            duracao={duracao}
            tocando={tocando}
            aoAlternar={alternar}
            aoBuscar={buscar}
            quadro={p.quadro}
            aoVideo={{ tempo: setTempo, tocando: setTocando, duracao: setDuracaoVideo }}
          />
        </Cartao>

        <Cartao className="hidden overflow-auto lg:block">
          <div className="flex h-9 items-center border-b border-white/5 px-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Detalhes</div>
          <div className="space-y-3 p-3">
            <PedirAoClaude slug={slug} />
            <EditorDeCorte slug={slug} corte={corte} tempoNoCorte={noCorte} />
            <dl className="grid grid-cols-2 gap-2 text-xs">
              {[
                ["Duração", timecode(dados.duracao)],
                ["Blocos", String(dados.blocos.length)],
                ["Trechos", String(trechos)],
                ["Legendas", String(dados.legendas.length)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-white/5 px-3 py-2">
                  <dt className="text-[10px] uppercase tracking-wider text-zinc-500">{k}</dt>
                  <dd className="font-mono text-sm tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Cartao>
      </div>

      <Cartao className="flex h-[19rem] shrink-0 flex-col">
        <div className="flex h-9 shrink-0 items-center gap-0.5 border-b border-white/5 px-2">
          <Botao icone="desfazer" aoClicar={desfazer} desligado={!historico.desfazer || ocupado} titulo={historico.proximoDesfazer ? `Desfazer: ${historico.proximoDesfazer} (Ctrl+Z)` : "Nada para desfazer"} />
          <Botao icone="refazer" aoClicar={refazer} desligado={!historico.refazer || ocupado} titulo={historico.proximoRefazer ? `Refazer: ${historico.proximoRefazer} (Ctrl+Shift+Z)` : "Nada para refazer"} />
          <span className="mx-1.5 h-4 w-px bg-white/10" />
          <Botao icone="dividir" rotulo="Dividir" aoClicar={dividir} desligado={!podeDividir || ocupado} titulo={podeDividir ? "Dividir o trecho na cabeça de reprodução (S)" : "Selecione um trecho e posicione a cabeça de reprodução dentro dele"} />
          <Botao icone="lixeira" rotulo="Excluir" aoClicar={excluir} desligado={!corte || ocupado} perigo titulo={corte ? "Excluir o trecho selecionado (Delete)" : "Selecione um trecho"} />
          {erro && <span className="ml-3 truncate text-xs text-red-400">{erro}</span>}
          <span className="mx-auto font-mono text-xs tabular-nums text-zinc-400"><span className="text-white">{timecode(tempo)}</span> / {timecode(dados.duracao)}</span>
          <Botao icone="menos" aoClicar={() => setZoom((z) => Math.max(0, z - 1))} desligado={zoom === 0} titulo="Menos zoom" />
          <input type="range" aria-label="Zoom da linha do tempo" min={0} max={ZOOMS.length - 1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="h-1 w-24 accent-[#ffd60a]" />
          <Botao icone="mais" aoClicar={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} desligado={zoom === ZOOMS.length - 1} titulo="Mais zoom" />
        </div>
        <div className="min-h-0 flex-1">
          <Timeline
            dados={dados}
            tempo={tempo}
            px={ZOOMS[zoom]}
            seguir={tocando}
            quadros={videoAtual ? p.quadros : undefined}
            onda={videoAtual ? p.onda : undefined}
            efeitos={p.sons.cues}
            selecao={selecao}
            aoSelecionar={(c) => setSelecao({ bloco: c.bloco, indice: c.indice })}
            aoAjustar={(c, i, f) => { setErro(undefined); executar(async () => setErro((await ajustarTrecho(slug, c.bloco, c.indice, c.arquivo, i, f)).erro)); }}
            aoBuscar={buscar}
          />
        </div>
      </Cartao>
      {p.rodape}
    </div>
  );
}
