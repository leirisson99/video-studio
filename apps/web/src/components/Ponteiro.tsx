"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const reduzMovimento = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export interface PonteiroApi {
  /** Mostra o cursor indo até o elemento (e rolando a tela até ele). */
  ir(alvo: Element | null, rotulo?: string): Promise<void>;
  clicar(): Promise<void>;
  /** "Digita" o texto no campo, letra por letra, chamando aplicar(parcial) a cada passo. */
  digitar(alvo: Element | null, texto: string, aplicar: (parcial: string) => void): Promise<void>;
  esconder(): void;
  /** Liga ou desliga a animação (desligada: as edições são aplicadas direto). */
  ativo: boolean;
}

/**
 * Cursor animado que mostra onde o Claude está editando na tela.
 * Não clica de verdade: as mudanças são feitas pelo código do editor; o cursor só mostra o caminho.
 */
export function usePonteiro(ativo: boolean): { api: PonteiroApi; overlay: ReactNode } {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [rotulo, setRotulo] = useState("Claude");
  const [cliques, setCliques] = useState(0);
  const ativoRef = useRef(ativo);
  ativoRef.current = ativo;
  const mostrar = () => ativoRef.current && !reduzMovimento();

  const ir = useCallback(async (alvo: Element | null, r = "Claude") => {
    if (!alvo || !mostrar()) return;
    alvo.scrollIntoView({ block: "nearest", behavior: "auto" });
    await esperar(60);
    const b = alvo.getBoundingClientRect();
    setRotulo(r);
    setPos({ x: b.left + Math.min(b.width * 0.35, 120), y: b.top + Math.min(b.height * 0.5, 28) });
    await esperar(750);
  }, []);
  const clicar = useCallback(async () => {
    if (!mostrar()) return;
    setCliques((n) => n + 1);
    await esperar(260);
  }, []);
  const digitar = useCallback(async (alvo: Element | null, texto: string, aplicar: (p: string) => void) => {
    if (!alvo || !mostrar()) return aplicar(texto);
    (alvo as HTMLElement).focus?.({ preventScroll: true });
    const passo = Math.max(1, Math.ceil(texto.length / 70)); // no máximo ~70 passos
    for (let i = passo; i < texto.length; i += passo) {
      aplicar(texto.slice(0, i));
      await esperar(22);
    }
    aplicar(texto);
    await esperar(160);
  }, []);
  const esconder = useCallback(() => setPos(null), []);

  useEffect(() => { if (!ativo) setPos(null); }, [ativo]);

  const overlay = pos && (
    <div aria-hidden className="pointer-events-none fixed left-0 top-0 z-[100]" style={{ transform: `translate(${pos.x}px, ${pos.y}px)`, transition: "transform 700ms cubic-bezier(.22,1,.36,1)" }}>
      <span key={cliques} className={`absolute -left-3 -top-3 size-6 rounded-full border-2 border-destaque ${cliques ? "animate-ponteiro-clique" : "opacity-0"}`} />
      <svg width="26" height="26" viewBox="0 0 24 24" className="drop-shadow-[0_2px_4px_rgba(0,0,0,.6)]">
        <path d="M4 2l15 9-6.5 1.5L9 19z" fill="#ffd02e" stroke="#000" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
      <span className="absolute left-6 top-5 whitespace-nowrap rounded-md bg-destaque px-2 py-0.5 text-[11px] font-bold text-black shadow-lg">{rotulo}</span>
    </div>
  );
  return { api: { ir, clicar, digitar, esconder, ativo }, overlay };
}
