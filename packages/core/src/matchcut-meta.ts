import type { Rosto } from "./projeto.js";

export interface RostosNaTroca {
  /** índice do primeiro segmento do bloco que entra */
  i: number;
  saida: Rosto;
  entrada: Rosto;
}

export interface Alinhamento {
  /** escala total do segmento que entra (já inclui o zoom de corte) */
  escala: number;
  x: number;
  y: number;
}

const lim = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const ESCALA_MAX = 1.3;

/**
 * Faz o rosto do plano que entra cair no mesmo lugar e no mesmo tamanho que o do plano que sai.
 * Só amplia (nunca encolhe, para não mostrar borda) e limita o deslocamento para o vídeo continuar cobrindo a tela.
 * Devolve null quando o ajuste é pequeno demais para valer.
 */
export function alinharRostos(
  r: { saida: Rosto; entrada: Rosto },
  escalaSaida: number,
  escalaEntrada: number,
  video: { largura: number; altura: number; topo: number; esquerda?: number },
  origem: { x: number; y: number },
): Alinhamento | null {
  const centro = (f: Rosto) => ({ x: (video.esquerda ?? 0) + (f.x + f.w / 2) * video.largura, y: video.topo + (f.y + f.h / 2) * video.altura });
  const cs = centro(r.saida);
  const ce = centro(r.entrada);
  const wSaida = r.saida.w * video.largura * escalaSaida;
  const wEntrada = r.entrada.w * video.largura;
  if (!(wEntrada > 0) || !(wSaida > 0)) return null;
  const S = lim(wSaida / wEntrada, Math.max(1, escalaEntrada), ESCALA_MAX);
  const alvoX = origem.x + escalaSaida * (cs.x - origem.x);
  const alvoY = origem.y + escalaSaida * (cs.y - origem.y);
  const folga = S - 1;
  const x = lim(alvoX - origem.x - S * (ce.x - origem.x), -(video.largura - origem.x) * folga, origem.x * folga);
  const y = lim(alvoY - origem.y - S * (ce.y - origem.y), -(folga * 400 + 30), folga * 400 + 30);
  if (Math.abs(x) < 6 && Math.abs(y) < 6 && Math.abs(S - escalaEntrada) < 0.02) return null;
  return { escala: Math.round(S * 1000) / 1000, x: Math.round(x), y: Math.round(y) };
}

