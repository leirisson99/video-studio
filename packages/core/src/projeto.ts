import { alinharRostos, type RostosNaTroca } from "./matchcut-meta.js";
import type { BrollNoProjeto } from "./broll.js";
import type { JanelaDeTela } from "./tela-meta.js";
import { QUADRO_RETRATO, resolucaoDe, type LayoutDeVideo, type Quadro } from "./formato-meta.js";
import { ajusteNaCaixa, caixasDoLayout } from "./layout-meta.js";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ZONA_SEGURA, alturaDaLegenda, cartaoDoQuadro, topoDaLegenda, topoDasTelas, type Estilo } from "./estilo-meta.js";
import { montarTimeline, paraTimeline, type Legenda, type Segmento } from "./legendas.js";
import type { EfeitosDeRender } from "./efeitos-render.js";
import type { BlocoPlano } from "./schemas.js";

/* ───────────── utilidades ───────────── */

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** JSON seguro para dentro de <script>. */
const js = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
const n = (x: number) => Math.round(x * 1000) / 1000;

/* ───────────── cartões de tela ───────────── */

export interface Cartao {
  id: string;
  tipo: "titulo" | "lista";
  bloco: string;
  inicio: number;
  fim: number;
  textos: string[];
  /** Instante em que cada texto entra (lista: um por vez, na hora em que é falado). */
  entradas: number[];
}

/**
 * Um cartão por bloco com texto de tela, sincronizado com a fala: um texto vira título;
 * vários viram lista "um por vez". Os tempos vêm da fala (palavra do plano), não do roteiro.
 */
export function montarCartoes(plano: BlocoPlano[], segmentos: Segmento[], duracao: number, estilo: Pick<Estilo, "telas">): Cartao[] {
  const cartoes: Cartao[] = [];
  for (const b of plano) {
    if (b.pulado || !b.tela.length) continue;
    const segs = segmentos.filter((s) => s.bloco === b.nome);
    if (!segs.length) continue;
    const ini = segs[0].destinoInicio;
    const ult = segs[segs.length - 1];
    const fimBloco = Math.min(ult.destinoInicio + (ult.origemFim - ult.origemInicio), duracao - 0.05);

    const entradas: number[] = [];
    b.tela.forEach((t, i) => {
      const bruto = t.arquivo ? paraTimeline(segmentos, t.arquivo, t.entraEm) : undefined;
      const minimo = i ? entradas[i - 1] + 0.3 : ini;
      entradas.push(n(Math.min(Math.max(bruto ?? ini, minimo), Math.max(fimBloco - 0.4, minimo))));
    });

    const id = `t${cartoes.length + 1}`;
    if (b.tela.length === 1) {
      const inicio = Math.max(0.1, entradas[0]);
      const fim = Math.min(fimBloco, inicio + estilo.telas.duracaoMaxTitulo);
      cartoes.push({ id, tipo: "titulo", bloco: b.nome, inicio: n(inicio), fim: n(Math.max(fim, Math.min(inicio + 1, duracao - 0.05))), textos: [b.tela[0].texto], entradas });
    } else {
      cartoes.push({ id, tipo: "lista", bloco: b.nome, inicio: entradas[0], fim: n(fimBloco), textos: b.tela.map((t) => t.texto), entradas });
    }
  }
  return cartoes;
}

/** Uma linha por bloco: o text-wrap: balance só equilibra bem dentro de um bloco (com <br> sobra palavra solta). */
export function linhasHtml(linhas: LinhaTitulo[], idBase?: string): string {
  return linhas.map((l, i) => `<div${idBase ? ` id="${idBase}l${i}"` : ""} class="ln${l.acento ? " acc" : ""}">${esc(l.texto)}</div>`).join("");
}

export interface LinhaTitulo {
  texto: string;
  acento: boolean;
}

/** Quebra o título em linhas: "A → B" e "Pergunta? Resposta" ficam em duas, a segunda em destaque. */
export function formatarTitulo(texto: string): { linhas: LinhaTitulo[]; tamanho: number } {
  const t = texto.replace(/👇/g, "↓").replace(/️/g, "").replace(/\s+/g, " ").trim();
  let linhas: LinhaTitulo[];
  if (t.includes("→")) {
    const [a, ...r] = t.split("→");
    linhas = [{ texto: a.trim(), acento: false }, { texto: `→ ${r.join("→").trim()}`, acento: true }];
  } else if (/\?\s+\S/.test(t)) {
    const i = t.indexOf("?") + 1;
    linhas = [{ texto: t.slice(0, i).trim(), acento: false }, { texto: t.slice(i).trim(), acento: true }];
  } else {
    linhas = [{ texto: t, acento: false }];
  }
  const maior = Math.max(...linhas.map((l) => l.texto.length));
  const tamanho = maior <= 12 ? 104 : maior <= 20 ? 92 : maior <= 28 ? 84 : 72;
  return { linhas, tamanho };
}

/* ───────────── legendas ───────────── */

export interface GrupoLegenda {
  id: string;
  inicio: number;
  fim: number;
  tamanho: number;
  palavras: { texto: string; inicio: number; fim: number }[];
}

/** Largura estimada de Montserrat 800: ~0,66 em por caractere. Reduz a fonte se o balão passar da faixa segura. */
export function tamanhoDaLegenda(palavras: string[], base: number, larguraMax = 900): number {
  const chars = palavras.join(" ").length;
  const largura = chars * 0.66 * base;
  return largura <= larguraMax ? base : Math.max(44, Math.floor((larguraMax / (chars * 0.66)) / 2) * 2);
}

export function montarGrupos(legendas: Legenda[], duracao: number, estilo: Pick<Estilo, "legendas">): GrupoLegenda[] {
  // o grupo abre 30 ms antes da primeira palavra e nunca no frame 0
  const abre = (l: Legenda) => Math.max(0.1, l.inicio - 0.03);
  return legendas.map((l, i) => {
    const prox = legendas[i + 1];
    const inicio = abre(l);
    // 20 ms de folga: dois grupos nunca aparecem juntos no frame da troca
    const fim = Math.min(prox ? abre(prox) - 0.02 : duracao, l.fim + 0.25, duracao - 0.05);
    return {
      id: `lg${i}`,
      inicio: n(inicio),
      fim: n(Math.max(fim, inicio + 0.2)),
      tamanho: tamanhoDaLegenda(l.palavras.map((p) => p.texto), estilo.legendas.tamanho),
      palavras: l.palavras.map((p) => ({ texto: p.texto, inicio: n(p.inicio), fim: n(p.fim) })),
    };
  });
}

/* ───────────── HTML ───────────── */

const CDN_GSAP = "https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js";

export interface EnquadramentoVideo {
  largura: number;
  altura: number;
  topo: number;
  /** Deslocamento horizontal (negativo quando o vídeo é mais largo que o quadro). Padrão 0. */
  esquerda?: number;
}

/**
 * Como o bruto ocupa o quadro:
 * - retrato com bruto vertical (o de sempre): ocupa a largura toda e a altura segue a proporção; o `topo` vem do estilo;
 * - bruto em paisagem num quadro de retrato: cobre a altura e corta os lados, centrado;
 * - bruto vertical num quadro de paisagem: cabe inteiro na altura, centrado (os lados ficam vazios);
 * - bruto em paisagem num quadro de paisagem: cobre o quadro.
 */
export function enquadrar(larguraBruto: number, alturaBruto: number, estilo: Pick<Estilo, "video">, quadro: Quadro = QUADRO_RETRATO): EnquadramentoVideo {
  const quadroDeitado = quadro.largura > quadro.altura;
  const brutoEmPe = alturaBruto > larguraBruto;
  if (quadroDeitado && brutoEmPe) {
    const largura = Math.round((quadro.altura * larguraBruto) / alturaBruto);
    return { largura, altura: quadro.altura, topo: 0, esquerda: Math.round((quadro.largura - largura) / 2) };
  }
  const escala = Math.max(quadro.largura / larguraBruto, quadro.altura / alturaBruto);
  const largura = Math.round(larguraBruto * escala);
  const altura = Math.round(alturaBruto * escala);
  const esquerda = Math.round((quadro.largura - largura) / 2);
  const topo = quadroDeitado ? Math.round((quadro.altura - altura) / 2) : Math.min(0, Math.max(estilo.video.topo, quadro.altura - altura));
  return { largura, altura, topo, ...(esquerda ? { esquerda } : {}) };
}

/** Ponto de onde a câmera dá zoom. Retrato: o do estilo (perto do rosto). Paisagem: o centro, um pouco acima. */
export function origemDaCamera(estilo: Pick<Estilo, "video">, quadro: Quadro = QUADRO_RETRATO): { x: number; y: number } {
  return quadro.largura > quadro.altura ? { x: Math.round(quadro.largura / 2), y: Math.round(quadro.altura * 0.45) } : { x: estilo.video.origemX, y: estilo.video.origemY };
}

/** Movimentos de câmera (escala do #cam) em instantes dos cortes e das frases-chave. */
export interface MovimentoCamera {
  tempo: number;
  de: number;
  para: number;
  duracao: number;
  ease: string;
}

/**
 * Escala da câmera em cada corte (alternando o zoom leve para esconder emendas) e os movimentos
 * dos efeitos: pullback na abertura, zoom in nos títulos, zoom out no último bloco.
 * Dois movimentos no mesmo instante: vale o de cima da lista (pullback, zoom out, zoom in).
 */
export function planoDeCamera(segmentos: Segmento[], cartoes: Cartao[], estilo: Pick<Estilo, "video">, fx?: EfeitosDeRender): { bases: { tempo: number; escala: number }[]; movimentos: MovimentoCamera[] } {
  const zoomCorte = fx ? fx.corteZoom?.escala ?? 1 : estilo.video.punchIn;
  const bases = segmentos.map((s, i) => ({ tempo: n(s.destinoInicio), escala: i % 2 && i > 0 ? zoomCorte : 1 }));
  const baseEm = (t: number) => [...bases].reverse().find((b) => b.tempo <= t + 1e-6)?.escala ?? 1;
  const movimentos: MovimentoCamera[] = [];
  // um movimento novo só entra se não encostar em outro (o GSAP avisa de tweens sobrepostos na mesma propriedade)
  const livre = (t: number, dur: number) => !movimentos.some((m) => t < m.tempo + m.duracao + 0.05 && m.tempo < t + dur + 0.05);
  if (fx?.pullback && segmentos.length) movimentos.push({ tempo: 0, de: fx.pullback.escala, para: 1, duracao: fx.pullback.duracao, ease: "expo.out" });
  const ultimo = segmentos.length ? segmentos[segmentos.length - 1].bloco : undefined;
  const primeiroDoUltimo = ultimo !== undefined && segmentos.some((s) => s.bloco !== ultimo) ? segmentos.find((s) => s.bloco === ultimo) : undefined;
  if (fx?.zoomOut && primeiroDoUltimo && livre(primeiroDoUltimo.destinoInicio, fx.zoomOut.duracao)) {
    const t = n(primeiroDoUltimo.destinoInicio);
    movimentos.push({ tempo: t, de: fx.zoomOut.escala, para: baseEm(t), duracao: fx.zoomOut.duracao, ease: "power2.inOut" });
  }
  if (fx?.zoomIn) {
    for (const k of cartoes) {
      if (k.tipo !== "titulo" || !livre(k.inicio, Math.min(fx.zoomIn.duracao, Math.max(0.3, k.fim - k.inicio))) || ultimo === k.bloco) continue;
      const b = baseEm(k.inicio);
      movimentos.push({ tempo: k.inicio, de: b, para: Math.max(b, fx.zoomIn.escala), duracao: Math.min(fx.zoomIn.duracao, Math.max(0.3, k.fim - k.inicio)), ease: "power2.inOut" });
    }
  }
  return { bases, movimentos: movimentos.sort((a, b) => a.tempo - b.tempo) };
}

const GRAO_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='.33 .33 .33 0 0 .33 .33 .33 0 0 .33 .33 .33 0 0 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",
  );

export function htmlIndex(p: { duracao: number; video: EnquadramentoVideo; segmentos: Segmento[]; estilo: Estilo; titulo: string; fx?: EfeitosDeRender; cartoes?: Cartao[]; /** há recorte da pessoa e títulos atrás dela */ recorte?: boolean; /** rostos medidos nas trocas de bloco (efeito match cut) */ rostosNasTrocas?: RostosNaTroca[]; /** B-roll (imagens e clipes seus) que cobrem a tela por 1 a 3 s */ broll?: BrollNoProjeto[]; /** tamanho do quadro (padrão: retrato 1080×1920) */ quadro?: Quadro; /** layout de cada bloco (só paisagem): câmera e conteúdo lado a lado durante o B-roll */ layouts?: Record<string, LayoutDeVideo>; /** tamanho do bruto cortado, para encaixar a câmera nas caixas do layout */ tamanhoBruto?: { largura: number; altura: number }; /** gravação de tela cortada junto com a câmera: vira o conteúdo do lado a lado no bloco todo */ telaGravada?: { asset: string; janelas: JanelaDeTela[] } }): string {
  const { duracao: d, video: v, estilo: e, fx } = p;
  const Q = p.quadro ?? QUADRO_RETRATO;
  const OR = origemDaCamera(e, Q);
  const origem = `${OR.x}px ${OR.y}px`;
  const cam = planoDeCamera(p.segmentos, p.cartoes ?? [], e, fx);
  const alvo = p.recorte ? '"#cam, #cam2"' : '"#cam"';
  // match cut: o rosto do plano que entra é alinhado ao do que sai; assenta em fx.matchCut.duracao
  const alinhados: { i: number; t: number; x: number; y: number; dur: number }[] = [];
  if (fx?.matchCut) {
    for (const r of p.rostosNasTrocas ?? []) {
      const b = cam.bases[r.i];
      const anterior = cam.bases[r.i - 1];
      if (!b || !anterior) continue;
      const a = alinharRostos(r, anterior.escala, b.escala, v, OR);
      if (!a) continue;
      b.escala = a.escala;
      const seguinte = cam.bases[r.i + 1]?.tempo ?? d;
      alinhados.push({ i: r.i, t: b.tempo, x: a.x, y: a.y, dur: n(Math.min(fx.matchCut.duracao, Math.max(0.1, seguinte - b.tempo - 0.05))) });
    }
  }
  const animMatch = alinhados
    .map((a) => `      tl.set(${alvo}, { x: ${a.x}, y: ${a.y} }, ${a.t});\n      tl.to(${alvo}, { x: 0, y: 0, duration: ${a.dur}, ease: "power2.out" }, ${a.t});`)
    .join("\n");
  // B-roll: arquivos seus (imagens com dados sensíveis já desfocados) por cima da câmera, abaixo dos textos
  const deitado = Q.largura > Q.altura;
  // gravação de tela: nos blocos com layout lado a lado ela é o conteúdo (e substitui o B-roll do bloco)
  const janelasTela = deitado && p.tamanhoBruto && p.telaGravada ? p.telaGravada.janelas.filter((j) => (p.layouts?.[j.bloco] ?? "camera") !== "camera") : [];
  const blocosComTela = new Set(janelasTela.map((j) => j.bloco));
  const itensBroll: BrollNoProjeto[] = [
    ...(p.broll ?? []).filter((b) => !blocosComTela.has(b.bloco)),
    ...janelasTela.map((j, i): BrollNoProjeto => ({ id: `tl${i + 1}`, asset: p.telaGravada!.asset, tipo: "video", inicio: j.inicio, duracao: j.duracao, bloco: j.bloco, arquivo: p.telaGravada!.asset, caixa: { x: 0, y: 0, w: Q.largura, h: Q.altura }, mediaInicio: j.inicio, motivo: "gravação de tela", desfocadas: null })),
  ];
  const layoutDe = (b: BrollNoProjeto): LayoutDeVideo => (deitado && p.tamanhoBruto ? p.layouts?.[b.bloco] ?? "camera" : "camera");
  const alturaLeg = alturaDaLegenda(e.legendas.tamanho);
  const topoLeg = topoDaLegenda(e, Q);
  const idsDe = (b: BrollNoProjeto) => (layoutDe(b) === "camera" ? [b.id] : [`${b.id}f`, b.id, `${b.id}c`]);
  const brollEl = itensBroll.map((b) => {
    const lay = layoutDe(b);
    const caixas = lay === "camera" ? null : caixasDoLayout(lay, Q, { topo: topoLeg, altura: alturaLeg });
    const caixa = caixas?.conteudo ?? b.caixa;
    const midia = b.tipo === "imagem"
      ? `<img id="${b.id}m" class="clip" src="assets/${b.asset}" data-start="${n(b.inicio)}" data-duration="${n(b.duracao)}" data-track-index="5" alt="">`
      : `<video id="${b.id}m" class="clip" src="assets/${b.asset}" muted playsinline data-start="${n(b.inicio)}" data-duration="${n(b.duracao)}" data-media-start="${n(b.mediaInicio ?? 0)}" data-track-index="5"></video>`;
    const conteudo = `      <div id="${b.id}" class="brw${caixas ? " ct" : ""}" style="left:${caixa.x}px;top:${caixa.y}px;width:${caixa.w}px;height:${caixa.h}px">${midia}</div>\n`;
    if (!caixas) return conteudo;
    const c = caixas.camera;
    const aj = ajusteNaCaixa(p.tamanhoBruto!.largura, p.tamanhoBruto!.altura, c, OR.y / Q.altura + (p.tamanhoBruto!.altura > p.tamanhoBruto!.largura ? 0.12 : 0));
    return `      <div id="${b.id}f" class="brf"></div>\n${conteudo}` +
      `      <div id="${b.id}c" class="brw brc" style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px"><video id="${b.id}cv" class="clip" src="assets/bruto-cortado.mp4" muted playsinline data-start="${n(b.inicio)}" data-duration="${n(b.duracao)}" data-media-start="${n(b.inicio)}" data-track-index="6" style="position:absolute;left:${aj.left}px;top:${aj.top}px;width:${aj.width}px;height:${aj.height}px;max-width:none;object-fit:cover"></video></div>\n`;
  }).join("");
  const animBroll = itensBroll.map((b) => {
    const ids = idsDe(b);
    const telas = p.recorte ? '"#telas, #telas-atras"' : '"#telas"';
    return ids.map((id) => {
      const fundo = id.endsWith("f") && ids.length > 1;
      return `      tl.fromTo("#${id}", { opacity: 0${fundo ? "" : ", scale: 0.94"} }, { opacity: 1${fundo ? "" : ", scale: 1"}, duration: 0.25, ease: "expo.out", immediateRender: false }, ${n(b.inicio)});\n` +
        `      tl.to("#${id}", { opacity: 0, duration: 0.2, ease: "expo.in" }, ${n(b.inicio + b.duracao - 0.2)});\n` +
        `      tl.set("#${id}", { opacity: 0 }, ${n(b.inicio + b.duracao)});`;
    }).join("\n") + "\n" +
      // enquanto o B-roll cobre a tela, os textos da tela saem e voltam depois (as legendas ficam)
      `      tl.set(${telas}, { opacity: 0 }, ${n(b.inicio)});\n` +
      `      tl.set(${telas}, { opacity: 1 }, ${n(b.inicio + b.duracao)});`;
  }).join("\n");
  const comMovimento = (t: number) => cam.movimentos.find((m) => Math.abs(m.tempo - t) < 0.05);
  // cada corte fixa a escala; onde há movimento de efeito, a escala parte do valor inicial do movimento (fromTo é seguro ao pular de quadro)
  // um corte que cai no meio de um movimento não o interrompe: o movimento termina e o próximo corte volta ao ritmo normal
  const dentroDeMovimento = (t: number) => cam.movimentos.some((m) => t > m.tempo + 0.05 && t < m.tempo + m.duracao);
  const ponches = cam.bases
    .filter((b, i) => i > 0 && !comMovimento(b.tempo) && !dentroDeMovimento(b.tempo))
    .map((b) => `      tl.set(${alvo}, { scale: ${b.escala}, transformOrigin: "${origem}" }, ${b.tempo});`)
    .concat(cam.movimentos.map((m) => `      tl.fromTo(${alvo}, { scale: ${n(m.de)}, transformOrigin: "${origem}" }, { scale: ${n(m.para)}, duration: ${n(m.duracao)}, ease: "${m.ease}", immediateRender: false }, ${m.tempo});`))
    .join("\n");
  // linha de base: antes de qualquer movimento a câmera está em escala 1 (os fromTo abaixo não fixam o estado de repouso)
  const abertura = `      tl.set(${alvo}, { scale: 1, transformOrigin: "${origem}" }, 0);\n${alinhados.length ? `      tl.set(${alvo}, { x: 0, y: 0 }, 0);\n` : ""}`;
  // camadas: vídeo → títulos atrás da pessoa → recorte da pessoa (mesmo enquadramento e mesmo zoom) → textos → legendas
  const atrasHost = p.recorte
    ? `      <div id="telas-atras" class="host" data-composition-id="telas-atras" data-composition-src="compositions/telas-atras.html"
           data-start="0" data-duration="${n(d)}" data-track-index="3" data-track-kind="graphics" data-width="${Q.largura}" data-height="${Q.altura}"></div>\n`
    : "";
  const cutout = p.recorte
    ? `      <div id="cam2" style="position:absolute;inset:0;overflow:hidden">
        <video id="pessoa" class="clip" src="assets/pessoa.webm" data-start="0" data-duration="${n(d)}" data-track-index="4" muted playsinline
               style="position:absolute;left:${v.esquerda ?? 0}px;top:${v.topo}px;width:${v.largura}px;height:${v.altura}px;object-fit:cover"></video>
      </div>\n`
    : "";
  const nGrao = Math.max(1, Math.round(d * 12));
  const grao = fx?.grain
    ? `      <div id="grao" style="position:absolute;inset:-120px;z-index:50;pointer-events:none;opacity:${fx.grain.opacidade};mix-blend-mode:overlay;background-image:url(&quot;${GRAO_SVG}&quot;);background-size:300px 300px"></div>\n`
    : "";
  const animGrao = fx?.grain ? `      tl.fromTo("#grao", { x: 0, y: 0 }, { x: -90, y: 70, duration: ${n(d)}, ease: "steps(${nGrao})" }, 0);\n` : "";
  // parallax: os textos andam menos que o vídeo nos movimentos de câmera (vão e voltam), em velocidades diferentes
  let animParallax = "";
  if (fx?.parallax && cam.movimentos.length) {
    const camadas = [{ id: "#telas", v: fx.parallax.foto }, ...(p.recorte ? [{ id: "#telas-atras", v: fx.parallax.fundo }] : [])];
    animParallax =
      camadas.map((c) => `      tl.set("${c.id}", { y: 0 }, 0);`).join("\n") +
      "\n" +
      cam.movimentos
        .flatMap((m) => {
          const meio = n(m.duracao / 2);
          return camadas.map((c) => {
            const y = Math.round(Math.max(-60, Math.min(60, (m.de - m.para) * 560 * c.v)));
            return `      tl.fromTo("${c.id}", { y: 0 }, { y: ${y}, duration: ${meio}, ease: "sine.out", immediateRender: false }, ${m.tempo});\n      tl.to("${c.id}", { y: 0, duration: ${meio}, ease: "sine.in" }, ${n(m.tempo + m.duracao / 2)});`;
          });
        })
        .join("\n") +
      "\n";
  }
  // trocas de bloco: onde a faixa (wipe) e a falha (glitch) acontecem
  const trocas = p.segmentos.map((s, i) => ({ t: n(s.destinoInicio), bloco: s.bloco, i })).filter((x) => x.i > 0 && x.bloco !== p.segmentos[x.i - 1].bloco);
  let wipeEl = "";
  let animWipe = "";
  if (fx?.wipe) {
    const dur = fx.wipe.duracao;
    let fimAnterior = 0;
    const linhas: string[] = [];
    for (const x of trocas) {
      const ini = n(x.t - dur / 2);
      if (ini < fimAnterior || x.t + dur / 2 > d) continue;
      linhas.push(`      tl.fromTo("#wipe", { x: 0 }, { x: ${Q.largura + 20}, duration: ${n(dur / 2)}, ease: "power3.in", immediateRender: false }, ${ini});`, `      tl.to("#wipe", { x: ${2 * (Q.largura + 20)}, duration: ${n(dur / 2)}, ease: "power3.out" }, ${n(x.t)});`);
      fimAnterior = n(x.t + dur / 2);
    }
    if (linhas.length) {
      wipeEl = `      <div id="wipe" style="position:absolute;left:-${Q.largura + 20}px;top:0;width:${Q.largura + 20}px;height:${Q.altura}px;z-index:45;pointer-events:none;background:var(--accent)"></div>\n`;
      animWipe = linhas.join("\n") + "\n";
    }
  }
  let glitchEl = "";
  let animGlitch = "";
  if (fx?.glitch) {
    const dur = fx.glitch.duracao;
    const alvos = trocas.filter((x) => /virada|erro|problema/i.test(x.bloco) && x.t + dur <= d).slice(0, fx.glitch.maximo);
    if (alvos.length) {
      glitchEl = `      <div id="glitch" style="position:absolute;inset:0;z-index:44;pointer-events:none;opacity:0">
        <div style="position:absolute;left:0;right:0;top:36%;height:84px;background:rgba(255,0,70,.5);mix-blend-mode:screen"></div>
        <div style="position:absolute;left:0;right:0;top:52%;height:46px;background:rgba(0,230,255,.45);mix-blend-mode:screen"></div>
        <div style="position:absolute;left:0;right:0;top:68%;height:14px;background:rgba(255,255,255,.55)"></div>
      </div>\n`;
      animGlitch =
        `      tl.set("#glitch", { opacity: 0 }, 0);\n      tl.set(${alvo}, { skewX: 0 }, 0);\n` +
        alvos.map((x) => `      tl.fromTo("#glitch", { opacity: 1 }, { opacity: 0, duration: ${n(dur)}, ease: "steps(4)", immediateRender: false }, ${x.t});\n      tl.fromTo(${alvo}, { skewX: ${n(fx.glitch!.deslocamento / 6)} }, { skewX: 0, duration: ${n(dur)}, ease: "steps(4)", immediateRender: false }, ${x.t});`).join("\n") +
        "\n";
    }
  }
  return `<!doctype html>
<html lang="pt-BR" data-resolution="${resolucaoDe(Q)}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${Q.largura}, height=${Q.altura}" />
    <title>${esc(p.titulo)}</title>
    <script src="${CDN_GSAP}"></script>
    <style>
      :root { --ground: #000; --ink: ${e.cores.texto}; --accent: ${e.cores.acento}; --font-display: "${e.fonte}", sans-serif; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: ${Q.largura}px; height: ${Q.altura}px; overflow: hidden; background: var(--ground); }
      #root { position: relative; width: ${Q.largura}px; height: ${Q.altura}px; overflow: hidden; font-family: var(--font-display); }
      #cam { position: absolute; inset: 0; overflow: hidden; }
      #bruto { position: absolute; left: ${v.esquerda ?? 0}px; top: ${v.topo}px; width: ${v.largura}px; height: ${v.altura}px; object-fit: cover; }
      .host { position: absolute; inset: 0; }
      .brw { position: absolute; opacity: 0; overflow: hidden; border-radius: 28px; background: #000; box-shadow: 0 24px 70px rgba(0,0,0,.6); }
      .brw img, .brw video { display: block; width: 100%; height: 100%; object-fit: cover; }
      .brw.ct { background: #111; }
      .brw.ct img, .brw.ct video { object-fit: contain; }
      .brf { position: absolute; inset: 0; opacity: 0; background: #0b0b0f; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${n(d)}" data-width="${Q.largura}" data-height="${Q.altura}">
      <div id="cam">
        <video id="bruto" class="clip" src="assets/bruto-cortado.mp4" data-start="0" data-duration="${n(d)}" data-track-index="0" data-has-audio="true" playsinline></video>
      </div>
${atrasHost}${cutout}${brollEl}      <div id="telas" class="host" data-composition-id="telas" data-composition-src="compositions/telas.html"
           data-start="0" data-duration="${n(d)}" data-track-index="1" data-track-kind="graphics" data-width="${Q.largura}" data-height="${Q.altura}"></div>
      <div id="legendas" class="host" data-composition-id="legendas" data-composition-src="compositions/legendas.html"
           data-start="0" data-duration="${n(d)}" data-track-index="2" data-track-kind="captions" data-width="${Q.largura}" data-height="${Q.altura}"></div>
${grao}${wipeEl}${glitchEl}    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
${abertura}${ponches}
${animGrao}${animMatch ? animMatch + "\n" : ""}${animParallax}${animBroll ? animBroll + "\n" : ""}${animWipe}${animGlitch}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
}

export interface PosicaoAtras {
  topo: number;
  tamanho: number;
}

/** Onde o rosto está, como fração do quadro do vídeo (x, y, largura, altura), como o `hyperframes measure face` devolve. */
export interface Rosto {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Posição de um título que passa atrás da pessoa: uns 20% do bloco ficam atrás da cabeça e o resto aparece acima dela
 * (se o texto ficasse todo na altura do rosto, a pessoa o esconderia por inteiro). Sem espaço acima da cabeça
 * dentro da área segura do app (enquadramento fechado demais), devolve null e o título fica na frente.
 */
export function posicaoAtras(texto: string, rosto: Rosto | undefined, video: EnquadramentoVideo, minTopo: number = ZONA_SEGURA.topo): PosicaoAtras | null {
  if (!rosto) return null;
  const f = formatarTitulo(texto);
  const tamanho = Math.min(Math.round(f.tamanho * 1.3), 140);
  const bloco = f.linhas.length * 1.08 * tamanho + 68;
  const rostoTopo = video.topo + rosto.y * video.altura;
  const cabeloTopo = rostoTopo - 0.26 * rosto.h * video.altura; // o cabelo passa da testa uns 26% da altura do rosto
  const topo = Math.round(cabeloTopo - 0.8 * bloco);
  if (topo < minTopo || topo + bloco > ZONA_SEGURA.base) return null;
  return { topo, tamanho };
}

const alturaDoBloco = (texto: string) => {
  const f = formatarTitulo(texto);
  return f.linhas.length * 1.08 * Math.min(Math.round(f.tamanho * 1.3), 140) + 68;
};

/**
 * Ajuste automático da altura do vídeo: se o título atrás da pessoa não cabe acima da cabeça, devolve o `topo` que
 * desce o vídeo o suficiente (nunca mais que o vídeo permite nem a ponto de o rosto sair por baixo). Sem necessidade, undefined.
 */
export function alturaAutomatica(textos: string[], rosto: Rosto | undefined, tamanhoVideo: { largura: number; altura: number }, estilo: Pick<Estilo, "video">, minTopo: number = ZONA_SEGURA.topo, quadro: Quadro = QUADRO_RETRATO): number | undefined {
  if (!rosto || !textos.length) return undefined;
  const v = enquadrar(tamanhoVideo.largura, tamanhoVideo.altura, estilo, quadro);
  const maior = Math.max(...textos.map(alturaDoBloco));
  const cabelo = v.topo + rosto.y * v.altura - 0.26 * rosto.h * v.altura;
  const falta = minTopo + 0.8 * maior - cabelo;
  if (falta <= 0) return undefined;
  const topo = Math.round(Math.min(0, v.topo + falta));
  if (topo === v.topo) return undefined;
  const rostoBase = topo + (rosto.y + rosto.h) * v.altura;
  return rostoBase > quadro.altura * 0.95 ? undefined : topo; // o queixo não pode sair da tela
}

/** Onde o título atrás da pessoa pode começar: abaixo da legenda quando ela fica na parte de cima. */
export function limiteSuperiorDoTexto(e: Pick<Estilo, "legendas">): number {
  const lt = topoDaLegenda(e);
  return lt < 960 ? Math.max(ZONA_SEGURA.topo, lt + alturaDaLegenda(e.legendas.tamanho) + 24) : ZONA_SEGURA.topo;
}

/** Brilho suave (glow) em volta do destaque, só quando o efeito está ligado e a cor é #RRGGBB. */
function brilho(fx: EfeitosDeRender | undefined, cor: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(cor);
  if (!fx?.glow || !m) return "";
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
  return ` text-shadow: 0 0 ${fx.glow.blur}px rgba(${r},${g},${b},${fx.glow.opacidade});`;
}

export function htmlTelas(cartoes: Cartao[], estilo: Estilo, duracao: number, fx?: EfeitosDeRender, atras?: Record<string, PosicaoAtras>, video?: EnquadramentoVideo, quadro: Quadro = QUADRO_RETRATO): string {
  const compId = atras ? "telas-atras" : "telas";
  const { telas: t, cores: c } = estilo;
  const pos = topoDasTelas(estilo, quadro);
  const cartao = cartaoDoQuadro(quadro);
  const entrada = fx?.easing?.entrada ?? t.entrada;
  const saida = fx?.easing?.saida ?? t.saida;
  const easeIn = fx?.easing ? "expo.out" : "power2.out";
  const easeOut = fx?.easing ? "expo.in" : "power2.in";
  const html = cartoes
    .map((k) => {
      const dur = n(k.fim - k.inicio);
      if (k.tipo === "titulo") {
        const f = formatarTitulo(k.textos[0]);
        // atrás da pessoa: letra maior e sem vidro, na posição calculada pela altura da cabeça
        const a = atras?.[k.id];
        const tam = a ? a.tamanho : f.tamanho;
        const topo = a ? a.topo : pos.titulo;
        const janela = fx?.trackMatte && video && !a;
        const card = `    <div id="${k.id}" class="card titulo clip${a ? " atras" : ""}${janela ? " matte" : ""}" style="top:${topo}px" data-start="${k.inicio}" data-duration="${dur}">
      <div class="big" style="font-size:${tam}px">${linhasHtml(f.linhas, fx?.maskReveal ? k.id : undefined)}</div>
    </div>`;
        if (!janela) return card;
        // track matte: o vídeo (ampliado) aparece só dentro das letras; as letras também ganham contorno para ler em qualquer fundo
        const lh = tam * 1.08;
        const textos = f.linhas.map((l, i) => `<text x="${quadro.largura / 2}" y="${n(topo + 34 + i * lh + tam * 0.84)}" text-anchor="middle" font-size="${tam}">${esc(l.texto)}</text>`).join("");
        return `    <svg width="0" height="0" style="position:absolute"><defs><clipPath id="${k.id}c" clipPathUnits="userSpaceOnUse"><g font-family="${estilo.fonte}, sans-serif" font-weight="800">${textos}</g></clipPath></defs></svg>
    <div id="${k.id}m" class="tm" style="clip-path:url(#${k.id}c)">
      <video id="${k.id}v" class="clip" src="assets/bruto-cortado.mp4" muted playsinline data-start="${k.inicio}" data-duration="${dur}" data-media-start="${k.inicio}" data-track-index="9"
             style="position:absolute;left:${video.esquerda ?? 0}px;top:${video.topo}px;width:${video.largura}px;height:${video.altura}px;object-fit:cover;transform:scale(${fx!.trackMatte!.zoom});transform-origin:${quadro.largura / 2}px ${topo + 120}px"></video>
    </div>
${card}`;
      }
      const itens = k.textos.map((x, i) => `      <div id="${k.id}i${i + 1}" class="item"><span class="n">${i + 1}</span><span>${esc(x)}</span></div>`).join("\n");
      return `    <div id="${k.id}" class="card lista clip" style="top:${pos.lista}px" data-start="${k.inicio}" data-duration="${dur}">\n${itens}\n    </div>`;
    })
    .join("\n");

  const anim = cartoes
    .map((k) => {
      const mascara = fx?.maskReveal && k.tipo === "titulo";
      const nLinhas = mascara ? formatarTitulo(k.textos[0]).linhas.length : 0;
      const linhas = mascara
        ? [
            // o vidro entra sem deslocar; cada linha sobe de dentro de uma máscara, uma depois da outra
            `    tl.fromTo("#${k.id}", { opacity: 0 }, { opacity: 1, duration: ${n(Math.min(entrada, 0.25))}, ease: "${easeIn}" }, ${k.inicio});`,
            ...Array.from({ length: nLinhas }, (_, i) => `    tl.fromTo("#${k.id}l${i}", { clipPath: "inset(0 0 100% 0)", y: 28 }, { clipPath: "inset(0 0 0% 0)", y: 0, duration: ${n(fx!.maskReveal!.duracao)}, ease: "expo.out" }, ${n(k.inicio + i * fx!.maskReveal!.atraso)});`),
          ]
        : [`    tl.fromTo("#${k.id}", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: ${entrada}, ease: "${easeIn}" }, ${k.inicio});`];
      if (fx?.trackMatte && video && k.tipo === "titulo" && !atras?.[k.id]) {
        linhas.push(`    tl.fromTo("#${k.id}m", { opacity: 0 }, { opacity: 1, duration: ${entrada}, ease: "${easeIn}", immediateRender: false }, ${k.inicio});`);
        linhas.push(`    tl.fromTo("#${k.id}v", { x: -50 }, { x: 50, duration: ${n(k.fim - k.inicio)}, ease: "none", immediateRender: false }, ${k.inicio});`);
        linhas.push(`    tl.to("#${k.id}m", { opacity: 0, duration: ${saida}, ease: "${easeOut}" }, ${n(Math.max(k.fim - saida, k.inicio + entrada))});`);
        linhas.push(`    tl.set("#${k.id}m", { opacity: 0 }, ${Math.min(k.fim, n(duracao - 0.05))});`);
      }
      if (k.tipo === "lista") {
        k.entradas.forEach((e, i) => {
          linhas.push(`    tl.fromTo("#${k.id}i${i + 1}", { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: ${entrada}, ease: "${easeIn}" }, ${Math.max(e, k.inicio)});`);
          if (i > 0) linhas.push(`    tl.to("#${k.id}i${i}", { opacity: ${c.opacidadeInativo}, duration: 0.3, ease: "power2.out" }, ${Math.max(e, k.inicio)});`);
        });
      }
      if (fx?.motionBlur) {
        const r = n(fx.motionBlur.raio);
        if (k.tipo === "titulo") linhas.push(`    tl.fromTo("#${k.id} .big", { filter: "blur(${r}px)" }, { filter: "blur(0px)", duration: ${n(Math.max(entrada, 0.3))}, ease: "${easeIn}", immediateRender: false }, ${k.inicio});`);
        else k.entradas.forEach((e, i) => linhas.push(`    tl.fromTo("#${k.id}i${i + 1} span", { filter: "blur(${r}px)" }, { filter: "blur(0px)", duration: ${n(Math.max(entrada, 0.3))}, ease: "${easeIn}", immediateRender: false }, ${Math.max(e, k.inicio)});`));
      }
      linhas.push(`    tl.to("#${k.id}", { opacity: 0, y: -14, duration: ${saida}, ease: "${easeOut}" }, ${n(Math.max(k.fim - saida, k.inicio + entrada))});`);
      linhas.push(`    tl.set("#${k.id}", { opacity: 0 }, ${Math.min(k.fim, n(duracao - 0.05))});`);
      return linhas.join("\n");
    })
    .join("\n");

  return `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: "${estilo.fonte}", sans-serif; color: ${c.texto}; }
    .card { position: absolute; left: ${cartao.esquerda}px; width: ${cartao.largura}px; border-radius: 36px; padding: 34px 44px;
            background: ${c.vidro}; backdrop-filter: blur(18px); opacity: 0; }
    .tm { position: absolute; inset: 0; opacity: 0; }
    .card.matte .big { color: transparent; -webkit-text-stroke: 3px ${c.texto}; }
    .card.matte .big .acc { -webkit-text-stroke-color: ${c.acento}; }
    .card.matte { background: radial-gradient(ellipse at center, rgba(0,0,0,.72) 0%, rgba(0,0,0,.6) 65%, rgba(0,0,0,0) 100%); backdrop-filter: none; border-radius: 40px; }
    .card.atras { background: none; backdrop-filter: none; text-shadow: 0 6px 34px rgba(0,0,0,.5); }
    .big { font-weight: 800; text-align: center; line-height: 1.08; }
    .big .ln { text-wrap: balance; }
    .acc { color: ${c.acento};${brilho(fx, c.acento)} }
    /* lista "um por vez": o vidro fica em cada linha, então só aparece o que já foi falado (sem caixa vazia cobrindo o rosto) */
    .card.lista { background: none; backdrop-filter: none; padding: 0; }
    .item { display: flex; gap: 22px; align-items: flex-start; font-weight: 800; font-size: ${t.tamanhoLista}px; line-height: 1.15; margin: 0 0 14px; padding: 18px 30px;
            border-radius: 28px; background: ${c.vidro}; backdrop-filter: blur(18px); opacity: 0; }
    .item .n { color: ${c.acento}; min-width: 44px;${brilho(fx, c.acento)} }
    .item span:last-child { text-wrap: balance; }
  </style>
  <div id="root" data-composition-id="${compId}" data-width="${quadro.largura}" data-height="${quadro.altura}">
${html}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${anim}
    window.__timelines["${compId}"] = tl;
  </script>
</template>
`;
}

export function htmlLegendas(grupos: GrupoLegenda[], estilo: Estilo, fx?: EfeitosDeRender, quadro: Quadro = QUADRO_RETRATO): string {
  const { legendas: l, cores: c } = estilo;
  const html = grupos
    .map((g) => {
      const palavras = g.palavras.map((p, i) => `<span id="${g.id}w${i}" class="w" style="font-size:${g.tamanho}px">${esc(p.texto)}</span>`).join("");
      return `    <div id="${g.id}" class="grp"><div class="pill">${palavras}</div></div>`;
    })
    .join("\n");

  const anim = grupos
    .map((g) => {
      const linhas = [`    tl.set("#${g.id}", { opacity: 1 }, ${g.inicio});`];
      g.palavras.forEach((p, i) => {
        const sel = `#${g.id}w${i}`;
        const ini = n(Math.max(g.inicio, p.inicio - 0.02));
        if (fx?.splitText) {
          // cada palavra entra deslizando um pouco, no tempo da fala (ease-out)
          linhas.push(`    tl.fromTo("${sel}", { opacity: 0, y: ${fx.splitText.deslocamento} }, { opacity: 1, y: 0, duration: ${n(fx.splitText.duracao)}, ease: "expo.out" }, ${i === 0 ? g.inicio : ini});`);
        }
        // palavra atual em amarelo, as demais em branco
        linhas.push(`    tl.set("${sel}", { color: "${i === 0 ? c.acento : c.texto}" }, ${g.inicio});`);
        if (i > 0) linhas.push(`    tl.set("${sel}", { color: "${c.acento}" }, ${ini});`);
        const prox = g.palavras[i + 1];
        if (prox) linhas.push(`    tl.set("${sel}", { color: "${c.texto}" }, ${n(Math.max(g.inicio, prox.inicio - 0.02))});`);
      });
      linhas.push(`    tl.to("#${g.id}", { opacity: 0, duration: 0.08, ease: "power2.in" }, ${n(Math.max(g.inicio, g.fim - 0.08))});`);
      linhas.push(`    tl.set("#${g.id}", { opacity: 0 }, ${g.fim});`);
      return linhas.join("\n");
    })
    .join("\n");

  return `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: "${estilo.fonte}", sans-serif; }
    .grp { position: absolute; left: 0; width: ${quadro.largura}px; top: ${topoDaLegenda(estilo, quadro)}px; display: flex; justify-content: center; opacity: 0; }
    .pill { padding: 16px 36px 20px; border-radius: 26px; background: ${c.fundoLegenda}; display: flex; gap: 18px; align-items: baseline; }
    .w { font-weight: 800; line-height: 1.1; color: ${c.texto}; white-space: nowrap;${fx?.splitText ? " display: inline-block; opacity: 0;" : ""} }
  </style>
  <div id="root" data-composition-id="legendas" data-width="${quadro.largura}" data-height="${quadro.altura}">
${html}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${anim}
    window.__timelines["legendas"] = tl;
  </script>
</template>
`;
}

/* ───────────── escrita do projeto ───────────── */

export const VERSAO_HYPERFRAMES = "0.10.80";

export interface DadosProjeto {
  dir: string;
  nome: string;
  plano: BlocoPlano[];
  legendas: Legenda[];
  estilo: Estilo;
  /** Duração real do vídeo cortado (ffprobe). */
  duracao: number;
  /** Tamanho do bruto cortado. */
  tamanhoVideo: { largura: number; altura: number };
  /** Efeitos da biblioteca que o render aplica (ver `efeitosDeRender`). Sem isso, só o padrão antigo. */
  efeitos?: EfeitosDeRender;
  /** O recorte da pessoa (assets/pessoa.webm) está pronto e vale para este vídeo cortado. */
  recorte?: boolean;
  /** Onde está o rosto no vídeo cortado (medido uma vez, ao recortar). */
  rosto?: Rosto;
  /** Rostos medidos antes e depois de cada troca de bloco (efeito match cut). */
  rostosNasTrocas?: RostosNaTroca[];
  /** B-roll já tratado (ver `prepararBroll`). */
  broll?: BrollNoProjeto[];
  /** Tamanho do quadro de saída. Padrão: retrato 1080×1920. */
  quadro?: Quadro;
  /** Layout de cada bloco (só paisagem). */
  layouts?: Record<string, LayoutDeVideo>;
  /** Gravação de tela já cortada (assets/tela-cortada.mp4) e onde ela existe no vídeo final. */
  telaGravada?: { asset: string; janelas: JanelaDeTela[] };
}

/** Escreve index.html, compositions/telas.html, compositions/legendas.html e os arquivos de projeto. `assets/bruto-cortado.mp4` já deve existir. */
export function escreverProjeto(d: DadosProjeto) {
  const { segmentos } = montarTimeline(d.plano);
  const dur = Math.floor(d.duracao * 100) / 100; // nunca passa do fim do arquivo (senão o render termina em preto)
  mkdirSync(join(d.dir, "compositions"), { recursive: true });
  mkdirSync(join(d.dir, "assets"), { recursive: true });

  const todos = montarCartoes(d.plano, segmentos, dur, d.estilo);
  // os primeiros títulos vão atrás da pessoa, mas só se o recorte dela estiver pronto
  const maxAtras = d.recorte && d.efeitos?.textoAtras && !((d.quadro?.largura ?? 0) > (d.quadro?.altura ?? 1)) ? d.efeitos.textoAtras.maximo : 0; // texto atrás da pessoa: só em retrato por enquanto
  // altura automática: desce o vídeo (e o ponto do zoom, que segue o rosto) só se o título atrás da pessoa precisar
  let estilo = d.estilo;
  let alturaAjustada: number | undefined;
  if (maxAtras > 0 && d.estilo.video.alturaAuto) {
    const titulos = todos.filter((x) => x.tipo === "titulo").slice(0, maxAtras).map((x) => x.textos[0]);
    const antes = enquadrar(d.tamanhoVideo.largura, d.tamanhoVideo.altura, d.estilo, d.quadro).topo;
    const novo = alturaAutomatica(titulos, d.rosto, d.tamanhoVideo, d.estilo, limiteSuperiorDoTexto(d.estilo), d.quadro);
    if (novo !== undefined) {
      estilo = { ...d.estilo, video: { ...d.estilo.video, topo: novo, origemY: d.estilo.video.origemY + (novo - antes) } };
      alturaAjustada = novo;
    }
  }
  let video = enquadrar(d.tamanhoVideo.largura, d.tamanhoVideo.altura, estilo, d.quadro);
  const posAtras: Record<string, PosicaoAtras> = {};
  const avisos: string[] = [];
  for (const k of todos.filter((x) => x.tipo === "titulo").slice(0, maxAtras)) {
    const pa = posicaoAtras(k.textos[0], d.rosto, video, limiteSuperiorDoTexto(d.estilo));
    if (pa) posAtras[k.id] = pa;
    else avisos.push(d.rosto ? `Título "${k.textos[0]}" ficou na frente: não há espaço acima da cabeça dentro da área segura do app (enquadramento fechado). Deixe mais espaço acima da cabeça ao gravar, ou desça o vídeo em Configurações.` : `Título "${k.textos[0]}" ficou na frente: não consegui medir a posição do rosto.`);
  }
  if (alturaAjustada !== undefined && !Object.keys(posAtras).length) {
    // nenhum título coube mesmo com o vídeo mais baixo: não mexe na altura à toa
    estilo = d.estilo;
    video = enquadrar(d.tamanhoVideo.largura, d.tamanhoVideo.altura, estilo, d.quadro);
    alturaAjustada = undefined;
  }
  if (d.telaGravada) {
    const usadas = d.telaGravada.janelas.filter((j) => (d.layouts?.[j.bloco] ?? "camera") !== "camera");
    if (!(d.quadro && d.quadro.largura > d.quadro.altura)) avisos.push("Há gravação de tela, mas ela só entra no formato paisagem (lado a lado). Neste vídeo ela não foi usada.");
    else if (!usadas.length) avisos.push("Há gravação de tela, mas nenhum bloco está com layout lado a lado (dividido ou câmera pequena). Ela não foi usada.");
    else avisos.push(`A gravação de tela aparece nos blocos ${[...new Set(usadas.map((j) => j.bloco))].join(", ")} e não é inspecionada: confira se ela não mostra dados sensíveis (nomes, e-mails, tokens, dados de clientes) antes de publicar. Nesses blocos o texto da tela sai para não cobrir o conteúdo.`);
  }
  const cartoes = todos.filter((k) => !posAtras[k.id]);
  const cartoesAtras = todos.filter((k) => posAtras[k.id]);
  const grupos = montarGrupos(d.legendas, dur, d.estilo);

  writeFileSync(join(d.dir, "index.html"), htmlIndex({ duracao: dur, video, segmentos, estilo, titulo: d.nome, fx: d.efeitos, cartoes: todos, recorte: cartoesAtras.length > 0, rostosNasTrocas: d.rostosNasTrocas, broll: d.broll, quadro: d.quadro, layouts: d.layouts, tamanhoBruto: d.tamanhoVideo, telaGravada: d.telaGravada }));
  if (!cartoesAtras.length) rmSync(join(d.dir, "compositions", "telas-atras.html"), { force: true });
  if (cartoesAtras.length) writeFileSync(join(d.dir, "compositions", "telas-atras.html"), htmlTelas(cartoesAtras, d.estilo, dur, d.efeitos, posAtras, undefined, d.quadro));
  writeFileSync(join(d.dir, "compositions", "telas.html"), htmlTelas(cartoes, d.estilo, dur, d.efeitos, undefined, video, d.quadro));
  writeFileSync(join(d.dir, "compositions", "legendas.html"), htmlLegendas(grupos, d.estilo, d.efeitos, d.quadro));
  const v = VERSAO_HYPERFRAMES;
  writeFileSync(
    join(d.dir, "package.json"),
    JSON.stringify(
      {
        name: d.nome, private: true, type: "module",
        scripts: {
          dev: `npx --yes hyperframes@${v} preview`,
          check: `npx --yes hyperframes@${v} check`,
          render: `npx --yes hyperframes@${v} render`,
        },
      },
      null, 2,
    ) + "\n",
  );
  writeFileSync(
    join(d.dir, "hyperframes.json"),
    JSON.stringify(
      {
        $schema: "https://hyperframes.heygen.com/schema/hyperframes.json",
        registry: "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
        paths: { blocks: "compositions", components: "compositions/components", assets: "assets" },
        media: { autoProxy: true },
      },
      null, 2,
    ) + "\n",
  );
  writeFileSync(join(d.dir, "meta.json"), JSON.stringify({ id: d.nome, name: d.nome, createdAt: new Date().toISOString() }, null, 2) + "\n");
  return { duracao: dur, cartoes, grupos, avisos, alturaAjustada };
}
