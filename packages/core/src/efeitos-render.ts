import type { Efeito } from "./efeitos-meta.js";

/** O que o render aplica, já em segundos e sem nada desligado. Efeito desligado na biblioteca fica `undefined`. */
export interface EfeitosDeRender {
  easing?: { entrada: number; saida: number };
  maskReveal?: { duracao: number; atraso: number };
  splitText?: { duracao: number; deslocamento: number };
  corteZoom?: { escala: number };
  pullback?: { escala: number; duracao: number };
  zoomIn?: { escala: number; duracao: number };
  zoomOut?: { escala: number; duracao: number };
  grain?: { opacidade: number };
  glow?: { blur: number; opacidade: number };
  /** Faixa de cor que atravessa a tela em cada troca de bloco. */
  wipe?: { duracao: number };
  /** Falha curta nas trocas para blocos de virada/erro. */
  glitch?: { duracao: number; deslocamento: number; maximo: number };
  /** Texto entra borrado e fica nítido (aproxima o borrão de movimento). `raio` em px. */
  motionBlur?: { raio: number };
  /** Os textos andam menos que o vídeo nos movimentos de câmera: fundo (texto atrás da pessoa) e foto (texto na frente), em fração do movimento. */
  parallax?: { fundo: number; foto: number };
  /** Na troca de bloco, alinha o rosto ao do plano anterior e assenta em `duracao` s. */
  matchCut?: { duracao: number };
  /** O título vira uma janela: o vídeo aparece dentro das letras, ampliado `zoom` vezes. */
  trackMatte?: { zoom: number };
  /** Quantos títulos (a partir do primeiro) passam atrás da pessoa. Só vale com o recorte pronto. */
  textoAtras?: { maximo: number };
}

/** Ids dos efeitos que o render sabe aplicar (a biblioteca marca esses como "aplicado"). */
export const EFEITOS_DO_RENDER = ["easing", "mask-reveal", "split-text", "corte-zoom", "pullback", "zoom-in", "zoom-out", "grain", "glow", "wipe", "glitch", "motion-blur", "parallax", "match-cut", "track-matte", "texto-atras"] as const;

export function efeitosDeRender(lista: Efeito[]): EfeitosDeRender {
  const get = (id: string) => {
    const e = lista.find((x) => x.id === id);
    if (!e || !e.ativo) return undefined;
    const v = (chave: string) => {
      const p = e.parametros.find((x) => x.chave === chave);
      if (!p) throw new Error(`Efeito ${id} sem o parâmetro ${chave}.`);
      return p.unidade === "ms" ? p.valor / 1000 : p.valor;
    };
    return v;
  };
  const out: EfeitosDeRender = {};
  let v = get("easing");
  if (v) out.easing = { entrada: v("entrada"), saida: v("saida") };
  if ((v = get("mask-reveal"))) out.maskReveal = { duracao: v("duracao"), atraso: v("atraso") };
  if ((v = get("split-text"))) out.splitText = { duracao: v("duracao"), deslocamento: v("deslocamento") };
  if ((v = get("corte-zoom"))) out.corteZoom = { escala: v("escala") };
  if ((v = get("pullback"))) out.pullback = { escala: v("escala"), duracao: v("duracao") };
  if ((v = get("zoom-in"))) out.zoomIn = { escala: v("escala"), duracao: v("duracao") };
  if ((v = get("zoom-out"))) out.zoomOut = { escala: v("escala"), duracao: v("duracao") };
  if ((v = get("grain"))) out.grain = { opacidade: v("opacidade") };
  if ((v = get("glow"))) out.glow = { blur: v("blur"), opacidade: v("opacidade") };
  if ((v = get("wipe"))) out.wipe = { duracao: v("duracao") };
  if ((v = get("glitch"))) out.glitch = { duracao: v("duracao"), deslocamento: v("deslocamento"), maximo: Math.round(v("maximo")) };
  if ((v = get("motion-blur"))) out.motionBlur = { raio: v("amostras") * 1.5 };
  if ((v = get("parallax"))) out.parallax = { fundo: v("fundo"), foto: v("foto") };
  if ((v = get("match-cut"))) out.matchCut = { duracao: v("duracao") };
  if ((v = get("track-matte"))) out.trackMatte = { zoom: v("zoom") };
  if ((v = get("texto-atras"))) out.textoAtras = { maximo: Math.round(v("maximo")) };
  return out;
}
