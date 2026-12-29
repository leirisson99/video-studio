"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ClipeCorte, DadosTimeline } from "@/lib/linhaDoTempo";
import { Icone } from "./editor/Icones";
import type { SomCue } from "./editor/tiposSom";

export type Selecao = { bloco: string; indice: number } | null;

const CORES = ["#3b82f6", "#a855f7", "#14b8a6", "#f97316", "#ec4899", "#84cc16"];
const MIN = 0.1;
const QUADRO = 1 / 30;
const CABECALHO = 88; // largura da coluna com os nomes das faixas
const aQuadro = (t: number) => Math.round(t / QUADRO) * QUADRO;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
type Arrasto = { bloco: string; indice: number; lado: "inicio" | "fim"; x0: number; inicio: number; fim: number };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function Faixa({ rotulo, icone, children, altura }: { rotulo: string; icone: string; children: ReactNode; altura: number }) {
  return (
    <div className="flex border-b border-white/5">
      <div className="sticky left-0 z-20 flex shrink-0 items-center gap-1.5 border-r border-white/5 bg-[#18181b] px-2 text-[10px] font-medium text-zinc-500" style={{ width: CABECALHO }}>
        {Icone[icone]({ className: "size-3.5" })}
        {rotulo}
      </div>
      <div className="relative bg-[#121214]" style={{ height: altura }}>{children}</div>
    </div>
  );
}

interface Props {
  dados: DadosTimeline;
  tempo: number;
  /** pixels por segundo (zoom) */
  px: number;
  seguir: boolean;
  quadros?: string;
  onda?: string;
  efeitos?: SomCue[];
  aoBuscar: (t: number) => void;
  selecao: Selecao;
  aoSelecionar: (c: ClipeCorte) => void;
  aoAjustar: (c: ClipeCorte, inicio: number, fim: number) => void;
}

export function Timeline({ dados, tempo, px: PX, seguir, quadros, onda, efeitos = [], aoBuscar, selecao, aoSelecionar, aoAjustar }: Props) {
  const [arrasto, setArrasto] = useState<Arrasto | null>(null);
  const rolagem = useRef<HTMLDivElement>(null);
  const largura = Math.max(dados.duracao * PX, 600);
  const passo = [1, 2, 5, 10, 15, 30, 60].find((p) => p * PX >= 64) ?? 60;
  const marcas = Array.from({ length: Math.floor(dados.duracao / passo) + 1 }, (_, i) => i * passo);
  const posicionar = (inicio: number, fim: number) => ({ left: inicio * PX, width: Math.max((fim - inicio) * PX - 2, 3) });

  // durante a reprodução, a rolagem acompanha a cabeça de reprodução
  useEffect(() => {
    const el = rolagem.current;
    if (!el || !seguir) return;
    const x = CABECALHO + tempo * PX;
    if (x > el.scrollLeft + el.clientWidth - 60 || x < el.scrollLeft + CABECALHO) el.scrollLeft = Math.max(0, x - CABECALHO - 80);
  }, [tempo, seguir, PX]);

  if (!dados.blocos.length) {
    return <p className="p-6 text-sm text-zinc-500">A linha do tempo aparece depois do plano de cortes. Rode <code className="rounded bg-zinc-800 px-1">pnpm videos episodio …</code>.</p>;
  }

  const buscarPorX = (clientX: number, el: HTMLElement) => {
    const x = clientX - el.getBoundingClientRect().left;
    aoBuscar(Math.min(dados.duracao, Math.max(0, x / PX)));
  };

  return (
    <div ref={rolagem} className="relative h-full select-none overflow-auto">
      <div className="relative" style={{ width: largura + CABECALHO }}>
        {/* régua: arrastar aqui move a cabeça de reprodução */}
        <div className="sticky top-0 z-30 flex h-6 border-b border-white/5 bg-[#18181b]">
          <div className="sticky left-0 z-20 shrink-0 border-r border-white/5 bg-[#18181b]" style={{ width: CABECALHO }} />
          <div
            className="relative flex-1 cursor-col-resize touch-none"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); buscarPorX(e.clientX, e.currentTarget); }}
            onPointerMove={(e) => { if (e.buttons === 1) buscarPorX(e.clientX, e.currentTarget); }}
          >
            {marcas.map((m) => (
              <span key={m} className="pointer-events-none absolute bottom-0 h-3 border-l border-white/20 pl-1 text-[10px] leading-3 text-zinc-500" style={{ left: m * PX }}>{mmss(m)}</span>
            ))}
          </div>
        </div>

        <div onClick={(e) => { const x = e.clientX - e.currentTarget.getBoundingClientRect().left - CABECALHO; if (x >= 0) aoBuscar(Math.min(dados.duracao, x / PX)); }}>
          <Faixa rotulo="Vídeo" icone="video" altura={64}>
            {quadros && (
              <div className="pointer-events-none absolute top-1 h-14 rounded-sm opacity-90" style={{ width: dados.duracao * PX, backgroundImage: `url(${quadros})`, backgroundSize: `${PX}px 100%`, backgroundRepeat: "repeat-x" }} />
            )}
            {dados.blocos.map((b) => (
              <div key={b.nome} className="absolute top-1 h-14" style={posicionar(b.inicio, b.fim)} title={b.nome}>
                {b.cortes.map((c) => {
                  const ativo = selecao?.bloco === c.bloco && selecao.indice === c.indice;
                  const arrastando = arrasto?.bloco === c.bloco && arrasto.indice === c.indice ? arrasto : null;
                  const dur = arrastando ? arrastando.fim - arrastando.inicio : c.fim - c.inicio;
                  const cor = CORES[b.indice % CORES.length];
                  const pegar = (lado: "inicio" | "fim") => ({
                    onPointerDown: (e: React.PointerEvent) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      aoSelecionar(c);
                      setArrasto({ bloco: c.bloco, indice: c.indice, lado, x0: e.clientX, inicio: c.origemInicio, fim: c.origemFim });
                    },
                    onPointerMove: (e: React.PointerEvent) => {
                      if (!arrasto || arrasto.lado !== lado || arrasto.bloco !== c.bloco || arrasto.indice !== c.indice) return;
                      const dt = (e.clientX - arrasto.x0) / PX;
                      if (lado === "inicio") {
                        const novo = Math.min(Math.max(0, aQuadro(c.origemInicio + dt)), c.origemFim - MIN);
                        setArrasto({ ...arrasto, inicio: r3(novo) });
                      } else {
                        const teto = c.duracaoArquivo ?? Infinity;
                        const novo = Math.min(Math.max(c.origemInicio + MIN, aQuadro(c.origemFim + dt)), teto);
                        setArrasto({ ...arrasto, fim: r3(novo) });
                      }
                    },
                    onPointerUp: (e: React.PointerEvent) => {
                      e.stopPropagation();
                      if (!arrasto) return;
                      const { inicio, fim } = arrasto;
                      setArrasto(null);
                      if (inicio !== c.origemInicio || fim !== c.origemFim) aoAjustar(c, inicio, fim);
                    },
                    onClick: (e: React.MouseEvent) => e.stopPropagation(),
                  });
                  return (
                    <div
                      key={c.indice}
                      role="button"
                      data-pt={`clip-${c.bloco}-${c.indice}`}
                      data-origem={`${c.origemInicio}-${c.origemFim}`}
                      onClick={(e) => { e.stopPropagation(); aoSelecionar(c); }}
                      title={`${b.nome} · trecho ${c.indice + 1} · ${(c.fim - c.inicio).toFixed(2)}s`}
                      className={`absolute top-0 h-14 overflow-hidden rounded-md text-left text-[11px] font-medium text-white ${ativo ? "z-10 ring-2 ring-white" : "ring-1 ring-black/60 hover:brightness-125"}`}
                      style={{ left: (c.inicio - b.inicio) * PX, width: Math.max(dur * PX, 3), background: quadros ? `${cor}${ativo ? "40" : "26"}` : `${cor}${ativo ? "" : "cc"}` }}
                    >
                      <span className="absolute inset-x-0 bottom-0 h-1" style={{ background: cor }} />
                      {c.indice === 0 && <span className="absolute left-1 top-1 max-w-[calc(100%-8px)] truncate rounded bg-black/65 px-1.5 py-0.5 text-[10px]">{b.nome}</span>}
                      <span className="absolute bottom-1.5 right-1 rounded bg-black/65 px-1 text-[10px] tabular-nums">{arrastando ? `${arrastando.inicio.toFixed(2)}→${arrastando.fim.toFixed(2)}` : `${(c.fim - c.inicio).toFixed(1)}s`}</span>
                      <i {...pegar("inicio")} title="Arraste para mudar o início" className="absolute left-0 top-0 z-20 h-full w-2 cursor-ew-resize touch-none bg-white/0 hover:bg-white/70" />
                      <i {...pegar("fim")} title="Arraste para mudar o fim" className="absolute right-0 top-0 z-20 h-full w-2 cursor-ew-resize touch-none bg-white/0 hover:bg-white/70" />
                    </div>
                  );
                })}
              </div>
            ))}
          </Faixa>
          <Faixa rotulo="Texto" icone="texto" altura={32}>
            {dados.telas.map((t, i) => (
              <div key={i} className="absolute top-1 h-6 truncate rounded-md bg-destaque px-2 text-[11px] font-bold leading-6 text-black" style={posicionar(t.inicio, t.fim)} title={t.texto}>{t.texto}</div>
            ))}
          </Faixa>
          <Faixa rotulo="Legendas" icone="legenda" altura={32}>
            {dados.legendas.map((l, i) => (
              <div key={i} className="absolute top-1 h-6 truncate rounded-md bg-violet-500/60 px-1.5 text-[10px] leading-6 text-white" style={posicionar(l.inicio, l.fim)} title={l.texto}>{l.texto}</div>
            ))}
          </Faixa>
          <Faixa rotulo="Efeitos" icone="efeito" altura={28}>
            {efeitos.map((c) => (
              <button
                key={c.id}
                type="button"
                title={`${c.nome} · ${c.volumeDb} dB${c.motivo ? ` · ${c.motivo}` : ""}`}
                onClick={(e) => { e.stopPropagation(); aoBuscar(c.tempo); }}
                className="absolute top-1 flex h-5 items-center gap-1 rounded-md bg-sky-500/80 px-1.5 text-[10px] font-medium text-white hover:bg-sky-400"
                style={{ left: c.tempo * PX }}
              >
                {Icone.audio({ className: "size-3" })}
                <span className="max-w-16 truncate">{c.nome}</span>
              </button>
            ))}
          </Faixa>
          <Faixa rotulo="Áudio" icone="audio" altura={40}>
            <div className="absolute top-1 h-8 overflow-hidden rounded-md border border-emerald-400/30 bg-emerald-500/10" style={{ left: 0, width: dados.duracao * PX - 2 }}>
              {onda ? (
                <div className="h-full w-full" style={{ backgroundImage: `url(${onda})`, backgroundSize: "100% 100%" }} />
              ) : (
                <span className="px-2 text-[10px] leading-8 text-emerald-300">voz · −14 LUFS</span>
              )}
            </div>
          </Faixa>
        </div>

        {/* cabeça de reprodução */}
        <div className="pointer-events-none absolute top-0 z-40 h-full w-px bg-white" style={{ left: CABECALHO + tempo * PX }}>
          <span className="absolute -left-[5px] top-0 size-[11px] rounded-b-sm bg-white [clip-path:polygon(0_0,100%_0,100%_60%,50%_100%,0_60%)]" />
        </div>
      </div>
      {dados.pulados.length > 0 && (
        <p className="px-3 py-2 text-[11px] text-red-300/80">Blocos pulados: {dados.pulados.map((p) => p.nome).join(", ")}</p>
      )}
    </div>
  );
}
