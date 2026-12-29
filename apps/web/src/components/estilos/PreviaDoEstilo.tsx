"use client";
import { useEffect, useState } from "react";
import type { Visual } from "@videos-studio/core/estilo-visual-meta";

const POS = { topo: "top-[18%]", meio: "top-[46%]", inferior: "bottom-[20%]" } as const;
const FRASE = "Esse é um exemplo de como as legendas aparecem neste estilo".split(" ");
const RUIDO = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='90' height='90'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='90' height='90' filter='url(%23n)' opacity='.55'/></svg>\")";

/**
 * Prévia animada (em loop, como um GIF) do estilo: legendas palavra por palavra com destaque, texto na tela entrando
 * e os efeitos do estilo (zoom nos cortes, brilho, grão, glitch…). `plano` = duração média de um plano, em segundos.
 */
export function PreviaDoEstilo({ visual, plano = 2.5, largura = "w-28" }: { visual: Visual | undefined; plano?: number; largura?: string }) {
  const [t, setT] = useState(0);
  const [parado, setParado] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setParado(true);
    const ini = performance.now();
    const id = setInterval(() => setT((performance.now() - ini) / 1000), 100);
    return () => clearInterval(id);
  }, []);

  const acento = visual?.acento ?? "#FFD02E";
  const leg = visual?.legendas;
  const n = leg?.maxPalavras ?? 3;
  const posLeg = leg?.posicao ?? "inferior";
  const tela = visual?.telas?.posicao ?? "auto";
  const posTela = tela === "auto" ? (posLeg === "topo" ? "inferior" : "topo") : tela;
  const tam = Math.round(((leg?.tamanho ?? 64) / 88) * 11 + 5);
  const lig = new Set(visual?.efeitos.ligar ?? []);
  const tem = (...ids: string[]) => ids.some((i) => lig.has(i));

  // tempo por palavra acompanha o ritmo do estilo (planos curtos = fala mais rápida)
  const pp = Math.min(0.55, Math.max(0.28, 0.2 + plano * 0.06));
  const ciclo = FRASE.length * pp + 1.2;
  const tc = parado ? 0.6 : t % ciclo;
  const idx = Math.min(FRASE.length - 1, Math.floor(tc / pp));
  const grupo = Math.floor(idx / n);
  const palavras = FRASE.slice(grupo * n, grupo * n + n);
  const atual = idx - grupo * n;

  // cortes: a cada `plano` s o quadro dá um punch-in (ou respira, no pullback)
  const intervalo = Math.min(6, Math.max(1.1, plano));
  const noCorte = tc % intervalo;
  const corte = Math.floor(tc / intervalo);
  let escala = 1;
  if (tem("corte-zoom", "zoom-in")) escala = corte % 2 ? 1.14 : 1.0;
  if (tem("pullback")) escala = 1.16 - 0.16 * Math.min(1, (tc % (intervalo * 2)) / (intervalo * 2));
  if (tem("zoom-out") && !tem("zoom-in", "corte-zoom")) escala = 1.0 + 0.12 * (1 - Math.min(1, tc / ciclo));
  const desfoque = tem("motion-blur") && noCorte < 0.18 ? 2.2 : 0;
  const glitch = tem("glitch") && tc % 2.4 < 0.15;

  // texto na tela: entra no começo do ciclo e some depois de ~2,2 s
  const telaAtiva = tc < 2.2;
  const entrada = Math.min(1, tc / 0.35);
  const deslocar = tem("wipe", "split-text", "mask-reveal");

  return (
    <div className={`${largura} relative aspect-[9/16] shrink-0 overflow-hidden rounded-lg border border-white/10 bg-gradient-to-b from-zinc-700 to-zinc-900`} aria-label="Prévia animada do estilo">
      <div
        className="absolute inset-0 transition-transform duration-150 ease-out"
        style={{ transform: `scale(${escala})`, filter: desfoque ? `blur(${desfoque}px)` : undefined, backgroundPosition: tem("parallax") ? `${Math.sin(tc) * 6}px 0` : undefined }}
      >
        <div className="absolute bottom-0 left-1/2 h-[46%] w-[58%] -translate-x-1/2 rounded-t-full bg-zinc-600/70" />
        <div className="absolute left-1/2 top-[30%] size-[26%] -translate-x-1/2 rounded-full bg-zinc-500/80" />
      </div>

      {telaAtiva && (
        <div className={`absolute inset-x-[6%] ${posTela === "topo" ? "top-[8%]" : "bottom-[8%]"}`} style={{ opacity: parado ? 1 : entrada, transform: deslocar && !parado ? `translateY(${(1 - entrada) * (posTela === "topo" ? -10 : 10)}px)` : undefined, clipPath: tem("wipe", "mask-reveal") && !parado ? `inset(0 ${(1 - entrada) * 100}% 0 0)` : undefined }}>
          <div className="mx-auto w-fit rounded bg-black/55 px-1.5 py-0.5 text-center text-[7px] font-extrabold leading-tight text-white" style={tem("glow") ? { boxShadow: `0 0 8px ${acento}88` } : undefined}>Título na tela</div>
        </div>
      )}

      <p
        className={`absolute inset-x-[5%] ${POS[posLeg]} text-center font-extrabold uppercase leading-tight text-white`}
        style={{ fontSize: tam, textShadow: glitch ? "2px 0 #ff2e63, -2px 0 #08f7fe" : tem("glow") ? `0 0 7px ${acento}, 0 1px 2px #000` : "0 1px 2px rgba(0,0,0,.9)", transform: glitch ? "translateX(1.5px)" : undefined }}
      >
        {palavras.map((p, i) => <span key={`${grupo}-${i}`} style={i === atual ? { color: acento } : undefined}>{p} </span>)}
      </p>

      {tem("grain") && <div className="pointer-events-none absolute inset-0 mix-blend-overlay" style={{ backgroundImage: RUIDO, opacity: 0.5, backgroundPosition: `${Math.round(t * 10) % 3 * 30}px ${Math.round(t * 10) % 5 * 20}px` }} />}
    </div>
  );
}
