/**
 * A montagem "tipografia mista" como composição HyperFrames: o mesmo motor do resto do app, com câmera,
 * transições e acabamento da biblioteca de efeitos. Funções puras: recebem o plano e devolvem o HTML.
 */
import type { EfeitosDeRender } from "./efeitos-render.js";
import { QUADRO_RETRATO, type Quadro } from "./formato-meta.js";
import type { Ajustes, BlocoDeTexto, Camera } from "./tipografia-meta.js";

export const QUADRO: Quadro = QUADRO_RETRATO;

/** Medidas de cada formato. `cabeca`: onde o topo da cabeça deve ficar; `queixo`: até onde ele pode descer com zoom. */
const medidas = (q: Quadro) => q.largura > q.altura
  ? { topo: 54, base: 1026, cabeca: 280, queixo: 1040, tamanhos: { s: 52, m: 68, k: 128 } }
  // no retrato, acima de `topo` ficam os botões do Reels
  : { topo: 140, base: 1760, cabeca: 500, queixo: 1780, tamanhos: { s: 66, m: 86, k: 162 } };

const CDN_GSAP = "https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js";

/** Caixa do rosto num instante, em fração do quadro do vídeo (como `hyperframes measure face` devolve). */
export interface RostoNoTempo { t: number; box: [number, number, number, number] }

export interface VideoNoQuadro { largura: number; altura: number; esquerda: number; topo: number }

const n = (v: number) => Math.round(v * 1000) / 1000;
const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
/** O cabelo passa da caixa do rosto em cerca de metade da altura dela. */
const topoDaCabeca = (r: RostoNoTempo) => r.box[1] - 0.48 * r.box[3];

/** Encaixa o vídeo no quadro (cobrindo tudo) e sobe ou desce para a cabeça ficar no lugar bom, sem faixa preta. */
export function encaixarVideo(largura: number, altura: number, rostos: RostoNoTempo[], quadro: Quadro = QUADRO): VideoNoQuadro {
  // gravação em pé num quadro deitado cabe inteira: cobrir cortaria a pessoa
  const emPeNoDeitado = quadro.largura > quadro.altura && altura > largura;
  const escala = emPeNoDeitado ? quadro.altura / altura : Math.max(quadro.largura / largura, quadro.altura / altura);
  const w = Math.round(largura * escala);
  const h = Math.round(altura * escala);
  const sobra = quadro.altura - h;
  const ideal = rostos.length ? medidas(quadro).cabeca - mediana(rostos.map(topoDaCabeca)) * h : sobra / 2;
  return { largura: w, altura: h, esquerda: Math.round((quadro.largura - w) / 2), topo: Math.round(Math.min(0, Math.max(sobra, ideal))) };
}

/** O zoom parte do topo da cabeça: assim ela cresce para baixo e nunca invade o texto de cima. */
export function origemDoZoom(video: VideoNoQuadro, rostos: RostoNoTempo[], quadro: Quadro = QUADRO): { x: number; y: number } {
  if (!rostos.length) return { x: quadro.largura / 2, y: Math.round(quadro.altura * 0.35) };
  const x = video.esquerda + mediana(rostos.map((r) => r.box[0] + r.box[2] / 2)) * video.largura;
  const y = video.topo + mediana(rostos.map(topoDaCabeca)) * video.altura;
  return { x: Math.round(x), y: Math.round(Math.max(0, y)) };
}

/** Quanto dá para aproximar sem o queixo sair de cena (nunca menos que 1,06, para o movimento ainda existir). */
export function zoomMaximo(video: VideoNoQuadro, origemY: number, rostos: RostoNoTempo[], quadro: Quadro = QUADRO): number {
  if (!rostos.length) return 1.2;
  const queixo = video.topo + mediana(rostos.map((r) => r.box[1] + r.box[3])) * video.altura;
  return queixo <= origemY ? 1.2 : n(Math.max(1.06, (medidas(quadro).queixo - origemY) / (queixo - origemY)));
}

export interface Movimento { inicio: number; duracao: number; de: number; para: number; ease: string }

/** Cada momento começa numa escala e, se pedir, anda até outra. */
export function movimentosDeCamera(momentos: { inicio: number; fim: number; camera: Camera }[], fx: EfeitosDeRender): Movimento[] {
  const perto = fx.corteZoom ? Math.max(fx.corteZoom.escala, 1.16) : 1.16;
  return momentos.map((m) => {
    const d = Math.max(0.1, m.fim - m.inicio);
    const lento = { duracao: n(d), ease: "sine.inOut" };
    if (m.camera === "perto") return { inicio: m.inicio, duracao: 0, de: perto, para: perto, ease: "none" };
    if (m.camera === "aproximar") return { inicio: m.inicio, de: 1, para: Math.min(1.22, fx.zoomIn?.escala ?? 1.18), ...lento };
    if (m.camera === "afastar") return { inicio: m.inicio, de: Math.min(1.22, fx.zoomOut?.escala ?? 1.18), para: 1, ...lento };
    if (m.camera === "impacto") return { inicio: m.inicio, duracao: n(Math.min(0.22, d)), de: 1, para: 1.18, ease: "expo.out" };
    if (m.camera === "abertura") return { inicio: m.inicio, duracao: n(Math.min(fx.pullback?.duracao ?? 0.8, d)), de: Math.min(1.45, fx.pullback?.escala ?? 1.35), para: 1, ease: "expo.out" };
    return { inicio: m.inicio, duracao: 0, de: 1, para: 1, ease: "none" };
  });
}

/** Largura aproximada da Inter ExtraBold, para a linha caber no espaço. */
const larguraDaLetra = 0.58;
const tamanhoDaLinha = (texto: string, base: number, espaco: number) => Math.round(Math.min(base, espaco / (Math.max(1, texto.length) * larguraDaLetra)));

const alturaDasLinhas = (tamanhos: number[]) => Math.round(tamanhos.reduce((h, t, i) => h + t * (i === tamanhos.length - 1 ? 1.15 : 0.92), 0));

export interface LugarDoTexto { topo: number; esquerda: number; largura: number; tamanhos: number[]; acima: boolean }

/** Onde o rosto está na horizontal, em pixels do quadro (para o texto poder ir ao lado, no formato deitado). */
export interface LadosDoRosto { de: number; ate: number }

/**
 * Onde o bloco fica: acima da cabeça, encolhendo até 55% se preciso. Sem espaço: no retrato, no peito;
 * no deitado, ao lado do rosto (ou no rodapé, se nem ao lado couber).
 * `cabeca` é o topo da cabeça na tela já com o maior zoom do momento; `queixo`, a base do rosto.
 */
export function lugarDoTexto(bloco: BlocoDeTexto, cabeca: number | null, queixo: number | null, ajustes: Pick<Ajustes, "escala" | "posicao">, quadro: Quadro = QUADRO, rosto: LadosDoRosto | null = null): LugarDoTexto {
  const m = medidas(quadro);
  const deitado = quadro.largura > quadro.altura;
  const coluna = deitado ? { esquerda: 260, largura: quadro.largura - 520 } : { esquerda: 60, largura: quadro.largura - 120 };
  const ajustar = (espaco: number) => bloco.linhas.map((l) => tamanhoDaLinha(l.texto, m.tamanhos[l.papel] * ajustes.escala, espaco));
  const tamanhos = ajustar(quadro.largura * (deitado ? 0.7 : 0.9));
  const altura = alturaDasLinhas(tamanhos);
  if (ajustes.posicao !== "baixo" && cabeca !== null) {
    const base = cabeca - 30;
    const escala = Math.min(1, (base - m.topo) / altura);
    if (escala >= (deitado ? 0.8 : 0.55)) {
      const menores = tamanhos.map((t) => Math.round(t * escala));
      return { ...coluna, topo: Math.round(base - alturaDasLinhas(menores)), tamanhos: menores, acima: true };
    }
  }
  if (ajustes.posicao === "acima" || cabeca === null) return { ...coluna, topo: m.topo + 40, tamanhos: tamanhos.map((t) => Math.round(t * 0.7)), acima: true };
  if (deitado) {
    const direita = rosto ? quadro.largura - rosto.ate : 0;
    const esquerda = rosto ? rosto.de : 0;
    const livre = Math.max(direita, esquerda) - 110;
    if (rosto && livre >= 360) {
      const largura = Math.min(720, Math.round(livre));
      const nosLados = ajustar(largura);
      return { esquerda: direita >= esquerda ? quadro.largura - 60 - largura : 60, largura, tamanhos: nosLados, topo: Math.round((quadro.altura - alturaDasLinhas(nosLados)) / 2), acima: false };
    }
    return { ...coluna, topo: m.base - altura, tamanhos, acima: false };
  }
  return { ...coluna, topo: Math.round(Math.min(m.base - altura, Math.max((queixo ?? 1300) + 20, 1320))), tamanhos, acima: false };
}

export interface DadosDaTipografia {
  duracao: number;
  /** Padrão: retrato 1080x1920. */
  quadro?: Quadro;
  tamanhoVideo: { largura: number; altura: number };
  blocos: BlocoDeTexto[];
  rostos: RostoNoTempo[];
  ajustes: Ajustes;
  fx: EfeitosDeRender;
  /** "original" ou a cor que substitui o fundo (só com o recorte da pessoa). */
  fundo: string;
  /** Há assets/pessoa.webm válido. */
  recorte: boolean;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Cada momento do plano já resolvido: quando vale, onde o texto fica e como a câmera anda. Serve ao render e à tela ao vivo. */
export function momentosDaEdicao(p: Pick<DadosDaTipografia, "duracao" | "quadro" | "tamanhoVideo" | "blocos" | "rostos" | "ajustes" | "fx">) {
  const d = n(p.duracao);
  const quadro = p.quadro ?? QUADRO;
  const video = encaixarVideo(p.tamanhoVideo.largura, p.tamanhoVideo.altura, p.rostos, quadro);
  const origem = origemDoZoom(video, p.rostos, quadro);
  const momentos = p.blocos
    .map((b) => ({ ...b, inicio: n(Math.min(...b.linhas.map((l) => l.t))) }))
    .sort((a, b) => a.inicio - b.inicio)
    .map((b, i, todos) => ({ ...b, inicio: i === 0 ? 0 : b.inicio, fim: n(todos[i + 1]?.inicio ?? d) }))
    .filter((b) => b.fim - b.inicio > 0.05);
  const limite = zoomMaximo(video, origem.y, p.rostos, quadro);
  const movimentos = movimentosDeCamera(momentos, p.fx).map((m) => ({ ...m, de: Math.min(m.de, limite), para: Math.min(m.para, limite) }));
  return {
    quadro,
    video,
    origem,
    momentos: momentos.map((m, i) => {
      const movimento = movimentos[i];
      const doMomento = p.rostos.filter((r) => r.t >= m.inicio - 0.6 && r.t <= m.fim + 0.6);
      const amostras = doMomento.length ? doMomento : p.rostos;
      const naTela = (y: number, escala: number) => origem.y + (video.topo + y * video.altura - origem.y) * escala;
      const zoom = Math.max(movimento.de, movimento.para);
      const cabeca = amostras.length ? Math.min(...amostras.map((r) => naTela(topoDaCabeca(r), zoom))) : null;
      const queixo = amostras.length ? Math.max(...amostras.map((r) => naTela(r.box[1] + r.box[3], zoom))) : null;
      const noX = (x: number) => origem.x + (video.esquerda + x * video.largura - origem.x) * zoom;
      const rosto = amostras.length ? { de: Math.min(...amostras.map((r) => noX(r.box[0]))), ate: Math.max(...amostras.map((r) => noX(r.box[0] + r.box[2]))) } : null;
      return { ...m, movimento, lugar: lugarDoTexto(m, cabeca, queixo, p.ajustes, quadro, rosto) };
    }),
  };
}

export function htmlTipografia(p: DadosDaTipografia): string {
  const d = n(p.duracao);
  const { quadro, video, origem, momentos } = momentosDaEdicao(p);
  const { largura: L, altura: A } = quadro;
  const trocaFundo = p.recorte && p.fundo !== "original";
  const movimentos = momentos.map((m) => m.movimento);
  const temBorrao = !!p.fx.motionBlur;
  const [de, ate] = p.ajustes.destaque;

  const textos = momentos.map((m, i) => {
    const lugar = m.lugar;
    const atras = m.atras && p.recorte && !lugar.acima;
    const linhas = m.linhas.map((l, j) => {
      const lado = m.linhas.length === 1 || l.papel === "k" ? "center" : j === 0 ? "flex-start" : "flex-end";
      const classe = l.papel === "k" ? `l k${p.fx.glow ? " brilho" : ""}` : "l";
      return `<div id="b${i}l${j}" class="${classe}" style="align-self:${lado};font-size:${lugar.tamanhos[j]}px">${esc(l.texto)}</div>`;
    }).join("");
    return { atras, html: `<div id="b${i}" class="bloco" style="top:${lugar.topo}px;left:${lugar.esquerda}px;width:${lugar.largura}px">${linhas}</div>`, m, i };
  });

  const anim: string[] = [];
  const origemCss = `${origem.x}px ${origem.y}px`;
  anim.push(`tl.set(".cam", { scale: 1, transformOrigin: "${origemCss}" }, 0);`);
  for (const mov of movimentos) {
    anim.push(mov.duracao
      ? `tl.fromTo(".cam", { scale: ${n(mov.de)} }, { scale: ${n(mov.para)}, duration: ${mov.duracao}, ease: "${mov.ease}", immediateRender: false }, ${mov.inicio});`
      : `tl.set(".cam", { scale: ${n(mov.para)} }, ${mov.inicio});`);
  }
  const borrao = temBorrao ? `blur(${n(p.fx.motionBlur!.raio * 2)}px)` : "blur(0px)";
  for (const { m, i } of textos) {
    anim.push(`tl.set("#b${i}", { autoAlpha: 0 }, 0);`, `tl.set("#b${i}", { autoAlpha: 1 }, ${m.inicio});`);
    m.linhas.forEach((l, j) => {
      const entra = n(Math.max(m.inicio, Math.min(l.t, m.fim - 0.2)));
      const x = (i + j) % 2 ? 140 : -140;
      anim.push(`tl.set("#b${i}l${j}", { autoAlpha: 0 }, 0);`);
      anim.push(`tl.fromTo("#b${i}l${j}", { autoAlpha: 0, x: ${x}, filter: "${borrao}" }, { autoAlpha: 1, x: 0, filter: "blur(0px)", duration: 0.2, ease: "power3.out", immediateRender: false }, ${entra});`);
    });
    anim.push(`tl.set("#b${i}", { autoAlpha: 0 }, ${n(m.fim)});`);
  }

  // transições: no começo do momento que as pede
  const wipes = p.fx.wipe ? momentos.filter((m) => m.transicao === "wipe" && m.inicio > 0.4) : [];
  for (const m of wipes) {
    const metade = n((p.fx.wipe!.duracao) / 2);
    anim.push(`tl.fromTo("#wipe", { x: 0 }, { x: ${L + 20}, duration: ${metade}, ease: "power3.in", immediateRender: false }, ${n(m.inicio - metade)});`, `tl.to("#wipe", { x: ${(L + 20) * 2}, duration: ${metade}, ease: "power3.out" }, ${m.inicio});`);
  }
  const glitches = p.fx.glitch ? momentos.filter((m) => m.transicao === "glitch") : [];
  if (glitches.length) anim.push('tl.set("#glitch", { opacity: 0 }, 0);');
  for (const m of glitches) {
    const dur = p.fx.glitch!.duracao;
    anim.push(`tl.fromTo("#glitch", { opacity: 1 }, { opacity: 0, duration: ${dur}, ease: "steps(4)", immediateRender: false }, ${m.inicio});`);
    anim.push(`tl.fromTo(".cam", { skewX: ${n(p.fx.glitch!.deslocamento / 4)} }, { skewX: 0, duration: ${dur}, ease: "steps(4)", immediateRender: false }, ${m.inicio});`);
  }
  if (p.fx.grain) anim.push(`tl.fromTo("#grao", { x: 0, y: 0 }, { x: -90, y: 70, duration: ${d}, ease: "steps(${Math.max(1, Math.round(d * 12))})" }, 0);`);

  const grao = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='.33 .33 .33 0 0 .33 .33 .33 0 0 .33 .33 .33 0 0 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;
  const posVideo = `position:absolute;left:${video.esquerda}px;top:${video.topo}px;width:${video.largura}px;height:${video.altura}px;object-fit:cover`;
  const bruto = `<video id="bruto" class="clip" src="assets/bruto-cortado.mp4" data-start="0" data-duration="${d}" data-track-index="0" data-has-audio="true" playsinline style="${posVideo}${trocaFundo ? ";opacity:0" : ""}"></video>`;
  const pessoa = p.recorte && (trocaFundo || textos.some((t) => t.atras))
    ? `      <div class="cam"><video id="pessoa" class="clip" src="assets/pessoa.webm" data-start="0" data-duration="${d}" data-track-index="1" muted playsinline style="${posVideo}"></video></div>\n`
    : "";

  return `<!doctype html>
<html lang="pt-BR" data-resolution="${L > A ? "landscape" : "portrait"}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${L}, height=${A}" />
    <script src="${CDN_GSAP}"></script>
    <style>
      @font-face { font-family: "Tipo"; src: url("assets/fonte.ttf"); font-weight: 800; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${L}px; height: ${A}px; overflow: hidden; background: #000; }
      #root { position: relative; width: ${L}px; height: ${A}px; overflow: hidden; font-family: "Tipo", Montserrat, sans-serif; font-weight: 800; }
      .cam { position: absolute; inset: 0; overflow: hidden; }
      .sombra { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,${p.ajustes.escurecer}) 100%); }
      .bloco { position: absolute; display: flex; flex-direction: column; filter: drop-shadow(0 3px 5px rgba(0,0,0,.65)) drop-shadow(0 0 26px rgba(0,0,0,.45)); }
      .l { color: #fff; white-space: nowrap; line-height: 1.08; letter-spacing: -0.03em; margin-bottom: -0.14em; }
      .l.k { padding: 0 0.04em; background: linear-gradient(100deg, ${de}, ${ate}); -webkit-background-clip: text; background-clip: text; color: transparent; position: relative; z-index: 1; }
      .l.k.brilho { text-shadow: 0 0 ${p.fx.glow?.blur ?? 0}px ${de}55; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${d}" data-width="${L}" data-height="${A}">
${trocaFundo ? `      <div style="position:absolute;inset:0;background:${p.fundo}"></div>\n` : ""}      <div class="cam">${bruto}</div>
${textos.filter((t) => t.atras).map((t) => `      ${t.html}`).join("\n")}
${pessoa}      <div class="sombra"></div>
${textos.filter((t) => !t.atras).map((t) => `      ${t.html}`).join("\n")}
${p.fx.grain ? `      <div id="grao" style="position:absolute;inset:-120px;opacity:${p.fx.grain.opacidade};mix-blend-mode:overlay;background-image:url(&quot;data:image/svg+xml;utf8,${encodeURIComponent(grao)}&quot;)"></div>\n` : ""}${glitches.length ? `      <div id="glitch" style="position:absolute;inset:0;opacity:0"><div style="position:absolute;left:0;right:0;top:36%;height:84px;background:rgba(255,0,70,.5);mix-blend-mode:screen"></div><div style="position:absolute;left:0;right:0;top:52%;height:46px;background:rgba(0,230,255,.45);mix-blend-mode:screen"></div></div>\n` : ""}${wipes.length ? `      <div id="wipe" style="position:absolute;left:-${L + 20}px;top:0;width:${L + 20}px;height:${A}px;background:${ate}"></div>\n` : ""}    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      ${anim.join("\n      ")}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
}
