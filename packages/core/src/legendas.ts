import { basename } from "node:path";
import type { BlocoPlano } from "./schemas.js";
import type { Transcricao } from "./transcricao.js";

/** Um trecho do vídeo final: de onde vem no bruto e onde cai na linha do tempo editada. */
export interface Segmento {
  bloco: string;
  arquivo: string;
  origemInicio: number;
  origemFim: number;
  destinoInicio: number;
  /** Número exato de quadros do trecho no vídeo final (a 30 fps): é o que o ffmpeg produz e o que as legendas assumem. */
  quadros: number;
}

export interface PalavraFinal {
  texto: string;
  inicio: number;
  fim: number;
}

export interface Legenda {
  inicio: number;
  fim: number;
  palavras: PalavraFinal[];
}

export const FPS = 30;

/**
 * Linha do tempo editada: os cortes de cada bloco gravado, em ordem, sem lacunas.
 * Cada trecho dura um número inteiro de quadros: o ffmpeg arredonda trechos fracionários e,
 * somando dezenas de cortes, legendas e telas sairiam adiantadas em relação ao vídeo.
 */
export function montarTimeline(plano: BlocoPlano[], fps = FPS): { segmentos: Segmento[]; duracao: number } {
  const segmentos: Segmento[] = [];
  let quadrosTotais = 0;
  for (const b of plano) {
    if (b.pulado) continue;
    for (const c of b.cortes) {
      if (!c.arquivo) throw new Error(`Corte sem arquivo no bloco "${b.nome}". Rode \`videos planejar\` de novo.`);
      const quadros = Math.max(1, Math.round((c.fim - c.inicio) * fps));
      segmentos.push({
        bloco: b.nome,
        arquivo: c.arquivo,
        origemInicio: c.inicio,
        origemFim: Math.round((c.inicio + quadros / fps) * 1e6) / 1e6,
        destinoInicio: quadrosTotais / fps,
        quadros,
      });
      quadrosTotais += quadros;
    }
  }
  return { segmentos, duracao: Math.round((quadrosTotais / fps) * 1000) / 1000 };
}

/** Converte um instante do bruto para a linha do tempo final (undefined se foi cortado). */
export function paraTimeline(segmentos: Segmento[], arquivo: string, t: number): number | undefined {
  const s = segmentos.find((x) => x.arquivo === arquivo && t >= x.origemInicio && t <= x.origemFim);
  return s ? s.destinoInicio + (t - s.origemInicio) : undefined;
}

const FIM_DE_FRASE = /[.!?…]$/;
const PAUSA = /[,;:]$/;

/**
 * Legendas a partir do que foi DITO (transcrição), não do roteiro: só palavras que
 * sobraram nos cortes, 2–4 por vez, quebrando em fim de frase e em pausas.
 */
export function gerarLegendas(
  plano: BlocoPlano[],
  transcricoes: Transcricao[],
  { min = 2, max = 4, lacunaMax = 0.5 } = {},
): Legenda[] {
  const { segmentos } = montarTimeline(plano);
  const porArquivo = new Map(transcricoes.map((t) => [basename(t.arquivo), t]));

  const palavras: PalavraFinal[] = [];
  for (const s of segmentos) {
    const t = porArquivo.get(s.arquivo);
    if (!t) continue;
    for (const p of t.palavras) {
      // a palavra fica se uma parte relevante dela está no corte (o início do corte foi ajustado pelo áudio)
      const sobra = Math.min(p.fim, s.origemFim) - Math.max(p.inicio, s.origemInicio);
      if (sobra < Math.min(0.15, (p.fim - p.inicio) * 0.4)) continue; // cortada
      const ini = s.destinoInicio + Math.max(p.inicio, s.origemInicio) - s.origemInicio;
      const fim = s.destinoInicio + Math.min(p.fim, s.origemFim) - s.origemInicio;
      palavras.push({ texto: p.palavra, inicio: ini, fim: Math.max(fim, ini + 0.05) });
    }
  }

  // depois de fim de frase (ou no começo) abre com maiúscula, mesmo que o plano tenha descartado o início da frase
  palavras.forEach((p, i) => {
    if (i === 0 || FIM_DE_FRASE.test(palavras[i - 1].texto)) p.texto = p.texto.replace(/^(\P{L}*)(\p{Ll})/u, (_, a, b) => a + b.toUpperCase());
  });

  const grupos: PalavraFinal[][] = [];
  let atual: PalavraFinal[] = [];
  const fechar = () => {
    if (atual.length) grupos.push(atual);
    atual = [];
  };
  palavras.forEach((p, i) => {
    const ant = atual[atual.length - 1];
    if (ant && p.inicio - ant.fim > lacunaMax) fechar();
    atual.push(p);
    const proxima = palavras[i + 1];
    const quebra =
      atual.length >= max ||
      FIM_DE_FRASE.test(p.texto) ||
      (atual.length >= min && PAUSA.test(p.texto)) ||
      (proxima !== undefined && proxima.inicio - p.fim > lacunaMax);
    if (quebra) fechar();
  });
  fechar();

  // não deixa uma palavra solta no fim de frase: junta à anterior se couber
  for (let i = grupos.length - 1; i > 0; i--) {
    const g = grupos[i];
    const anterior = grupos[i - 1];
    const colado = g[0].inicio - anterior[anterior.length - 1].fim <= lacunaMax;
    if (g.length < min && colado && anterior.length + g.length <= max + 1 && !FIM_DE_FRASE.test(anterior[anterior.length - 1].texto)) {
      anterior.push(...g);
      grupos.splice(i, 1);
    }
  }

  return grupos.map((g) => ({ inicio: g[0].inicio, fim: g[g.length - 1].fim, palavras: g }));
}

/* ───────────── SRT ───────────── */

export function tempoSrt(s: number): string {
  const ms = Math.round(s * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const seg = Math.floor((ms % 60_000) / 1000);
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${p(h)}:${p(m)}:${p(seg)},${p(ms % 1000, 3)}`;
}

export function legendasParaSrt(legendas: Legenda[]): string {
  return legendas
    .map((l, i) => {
      // cada legenda fica na tela até a próxima começar (sem piscar entre palavras próximas)
      const prox = legendas[i + 1];
      const fim = prox && prox.inicio - l.fim < 0.35 ? prox.inicio : l.fim;
      return `${i + 1}\n${tempoSrt(l.inicio)} --> ${tempoSrt(fim)}\n${l.palavras.map((p) => p.texto).join(" ")}\n`;
    })
    .join("\n");
}
