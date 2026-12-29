import type { LayoutDeVideo, Quadro } from "./formato-meta.js";

export interface Caixa { x: number; y: number; w: number; h: number }

const MARGEM = 60;

/**
 * Onde ficam a câmera e o conteúdo em cada layout (só em paisagem). A faixa da legenda fica livre:
 * as caixas ocupam o espaço que sobra acima ou abaixo dela.
 * - dividido: câmera à esquerda, conteúdo à direita, duas caixas iguais;
 * - camera-pequena: conteúdo no quadro quase todo, câmera pequena no canto de baixo à direita.
 */
export function caixasDoLayout(layout: LayoutDeVideo, quadro: Quadro, legenda: { topo: number; altura: number }): { camera: Caixa; conteudo: Caixa | null } {
  const { largura: W, altura: H } = quadro;
  const legendaEmCima = legenda.topo < H / 2;
  const y0 = legendaEmCima ? legenda.topo + legenda.altura + 24 : MARGEM;
  const y1 = legendaEmCima ? H - MARGEM : legenda.topo - 24;
  const h = Math.max(200, y1 - y0);
  if (layout === "dividido") {
    const w = Math.round((W - 3 * MARGEM) / 2);
    return { camera: { x: MARGEM, y: y0, w, h }, conteudo: { x: 2 * MARGEM + w, y: y0, w, h } };
  }
  if (layout === "camera-pequena") {
    const lado = Math.round(Math.min(h * 0.42, 400));
    const conteudo = { x: MARGEM, y: y0, w: W - 2 * MARGEM, h };
    return { conteudo, camera: { x: conteudo.x + conteudo.w - lado - 24, y: conteudo.y + conteudo.h - lado - 24, w: lado, h: lado } };
  }
  return { camera: { x: 0, y: 0, w: W, h: H }, conteudo: null };
}

/** Posição do vídeo bruto dentro de uma caixa: cobre a caixa, centrado na horizontal e com o rosto (foco) na vertical. */
export function ajusteNaCaixa(larguraBruto: number, alturaBruto: number, caixa: { w: number; h: number }, focoY = 0.4): { left: number; top: number; width: number; height: number } {
  const escala = Math.max(caixa.w / larguraBruto, caixa.h / alturaBruto);
  const width = Math.round(larguraBruto * escala), height = Math.round(alturaBruto * escala);
  const left = Math.round((caixa.w - width) / 2);
  const top = Math.round(Math.min(0, Math.max(caixa.h - height, caixa.h / 2 - focoY * height)));
  return { left, top, width, height };
}
