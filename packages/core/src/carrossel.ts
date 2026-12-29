import { z } from "zod";
import type { Estilo } from "./estilo.js";

/**
 * Carrossel: slides estáticos (4:5 ou 1:1) no estilo da série. Este arquivo é puro (sem fs),
 * para a interface mostrar a mesma prévia que o exportador gera.
 */
export const TIPOS_SLIDE = ["capa", "conteudo", "lista", "cta"] as const;
export type TipoSlide = (typeof TIPOS_SLIDE)[number];

/** Como o slide usa a imagem. "texto" = a imagem (se houver) vira fundo escurecido. */
export const LAYOUTS = ["texto", "imagem-topo", "imagem-cheia", "exemplo"] as const;
export type Layout = (typeof LAYOUTS)[number];

export const SlideSchema = z.object({
  tipo: z.enum(TIPOS_SLIDE).default("conteudo"),
  layout: z.enum(LAYOUTS).default("texto"),
  /** Etiqueta do layout "exemplo" (padrão: "Exemplo"). */
  rotulo: z.string().default(""),
  titulo: z.string().default(""),
  texto: z.string().default(""),
  /** Só no tipo "lista". */
  itens: z.array(z.string()).default([]),
  /** Imagem de fundo: caminho relativo a workspace/imagens. */
  imagem: z.string().optional(),
  /** Só no "cta": o texto do botão em destaque (ex.: "Siga para a parte 2"). */
  destaque: z.string().default(""),
});
export type Slide = z.infer<typeof SlideSchema>;

export const FORMATOS = { "4:5": { largura: 1080, altura: 1350 }, "1:1": { largura: 1080, altura: 1080 } } as const;
export type Formato = keyof typeof FORMATOS;

const COR = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const FONTES_DO_TEMA = {
  sans: "'Montserrat','Segoe UI',Arial,sans-serif",
  serif: "'Playfair Display','DejaVu Serif',Georgia,serif",
  mono: "'JetBrains Mono','DejaVu Sans Mono',monospace",
  condensada: "'Oswald','Roboto Condensed','Arial Narrow',sans-serif",
} as const;
/** Visual copiado de um exemplo. Sem tema, vale o estilo da série. */
export const TemaSchema = z.object({
  fundo: COR,
  /** Segunda cor do degradê; igual ao fundo quando é liso. */
  fundo2: COR,
  texto: COR,
  acento: COR,
  fonte: z.enum(["sans", "serif", "mono", "condensada"]),
  alinhamento: z.enum(["esquerda", "centro"]),
  vertical: z.enum(["topo", "centro", "base"]),
  caixaAlta: z.boolean(),
  barra: z.boolean(),
});
export type Tema = z.infer<typeof TemaSchema>;

function cssDoTema(t: Tema) {
  const centro = t.alinhamento === "centro";
  return `
.slide{background:linear-gradient(160deg,${t.fundo},${t.fundo2});color:${t.texto};font-family:${FONTES_DO_TEMA[t.fonte]};justify-content:${{ topo: "flex-start", centro: "center", base: "flex-end" }[t.vertical]};padding-top:150px;padding-bottom:150px${centro ? ";text-align:center;align-items:center" : ""}}
html,body{background:${t.fundo}}
p.corpo{color:${t.texto};opacity:.86}
.pagina{color:${t.texto};opacity:.55}
.a,.marca,.seta{color:${t.acento}}
.barra{background:${t.acento};display:${t.barra ? "block" : "none"}}
.num{background:${t.acento};color:${t.fundo}}
.item{text-align:left}
.botao{background:${t.acento};color:${t.fundo}${centro ? ";align-self:center" : ""}}
${t.caixaAlta ? "h1,h2{text-transform:uppercase}" : ""}`;
}

export const CarrosselSchema = z.object({
  tema: TemaSchema.optional(),
  /** Outras opções de gancho para a capa. */
  ganchos: z.array(z.string()).optional(),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "use minúsculas e hífens"),
  titulo: z.string().default(""),
  formato: z.enum(["4:5", "1:1"]).default("4:5"),
  /** Rótulo pequeno no topo dos slides (ex.: o nome da série). */
  marca: z.string().default(""),
  slides: z.array(SlideSchema).default([]),
  origem: z.object({ roteiro: z.string().optional(), tema: z.string().optional(), custoUsd: z.number().optional() }).optional(),
  criadoEm: z.string().datetime(),
  atualizadoEm: z.string().datetime(),
});
export type Carrossel = z.infer<typeof CarrosselSchema>;

export const escaparHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Texto com **destaque** vira <span class="a">. O resto é escapado. */
export function comDestaque(texto: string): string {
  return escaparHtml(texto).replace(/\*\*(.+?)\*\*/g, '<span class="a">$1</span>');
}

/** Tamanho (px) que cabe: o título encolhe conforme o texto cresce. */
export function tamanhoDoTitulo(texto: string, base: number): number {
  const n = texto.replace(/\*\*/g, "").length;
  const f = n <= 18 ? 1 : n <= 34 ? 0.82 : n <= 60 ? 0.66 : n <= 90 ? 0.54 : 0.44;
  return Math.round(base * f);
}

export function tamanhoDoCorpo(texto: string, base: number): number {
  const n = texto.length;
  const f = n <= 60 ? 1 : n <= 120 ? 0.85 : n <= 200 ? 0.72 : n <= 320 ? 0.6 : 0.5;
  return Math.round(base * f);
}

export interface OpcoesHtml {
  /** URL da fonte Montserrat 800 (latin) e 800 (latin-ext) para o @font-face. */
  fonte800: string;
  fonte800Ext?: string;
  /** Transforma o caminho de uma imagem da biblioteca em URL (http na interface, file:// na exportação). */
  urlDaImagem: (caminho: string) => string;
  estilo: Pick<Estilo, "cores">;
}

const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

function css(o: OpcoesHtml, l: number, a: number, fundo: string) {
  const c = o.estilo.cores;
  return `
@font-face{font-family:'Montserrat';font-weight:800;src:url('${o.fonte800}') format('woff2');unicode-range:${LATIN}}
${o.fonte800Ext ? `@font-face{font-family:'Montserrat';font-weight:800;src:url('${o.fonte800Ext}') format('woff2');unicode-range:${LATIN_EXT}}` : ""}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${l}px;height:${a}px;background:${fundo};overflow:hidden}
.slide{position:relative;width:${l}px;height:${a}px;overflow:hidden;padding:96px 90px;display:flex;flex-direction:column;justify-content:center;gap:36px;font-family:'Montserrat','Segoe UI',Arial,sans-serif;font-weight:800;color:${c.texto};background:
  radial-gradient(900px 700px at 100% 0%, rgba(255,214,10,.10), transparent 60%), ${fundo}}
.slide.com-imagem::before{content:"";position:absolute;inset:0;background:var(--img) center/cover;z-index:0}
.slide.com-imagem::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,13,18,.55),rgba(11,13,18,.88));z-index:0}
.slide>*{position:relative;z-index:1}
.a{color:${c.acento}}
.marca{position:absolute;top:64px;left:90px;font-size:26px;letter-spacing:.14em;text-transform:uppercase;color:${c.acento}}
.pagina{position:absolute;bottom:60px;left:90px;font-size:28px;color:rgba(255,255,255,.55)}
.seta{position:absolute;bottom:50px;right:90px;font-size:56px;line-height:1;color:${c.acento}}
h1,h2{line-height:1.08;text-wrap:balance;letter-spacing:-.01em}
.barra{width:120px;height:10px;border-radius:5px;background:${c.acento}}
p.corpo{line-height:1.3;color:rgba(255,255,255,.86);text-wrap:pretty}
.item{display:flex;align-items:flex-start;gap:28px}
.num{flex:none;width:68px;height:68px;border-radius:50%;background:${c.acento};color:#0b0d12;display:grid;place-items:center;font-size:36px}
.item span.t{line-height:1.25;padding-top:8px}
.foto{position:absolute;left:0;right:0;top:0;height:54%;background:var(--img) center/cover;border-radius:0 0 56px 56px;z-index:0}
.slide.imagem-topo{justify-content:flex-start;padding-top:calc(54% + 56px);gap:28px}
.slide.imagem-cheia{justify-content:flex-end;padding-bottom:150px}
.slide.imagem-cheia::before{content:"";position:absolute;inset:0;background:var(--img) center/cover;z-index:0}
.slide.imagem-cheia::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,13,18,.05) 35%,rgba(11,13,18,.92) 88%);z-index:0}
.slide.exemplo{justify-content:flex-start;padding-top:132px;padding-bottom:130px;gap:28px}
.moldura{position:relative;flex:1;min-height:0;border:6px solid ${c.acento};border-radius:32px;background:#11141b var(--img) center/contain no-repeat;margin:34px 0 4px}
.etiqueta{position:absolute;top:-26px;left:32px;background:${c.acento};color:#0b0d12;border-radius:999px;padding:8px 26px;font-size:28px;letter-spacing:.08em;text-transform:uppercase}
.botao{align-self:flex-start;background:${c.acento};color:#0b0d12;border-radius:999px;padding:26px 48px;font-size:44px;margin-top:12px}
`;
}

/** HTML completo de um slide (página do tamanho exato do formato). */
export function htmlSlide(c: Carrossel, indice: number, o: OpcoesHtml): string {
  const s = c.slides[indice];
  if (!s) throw new Error(`Slide ${indice + 1} não existe.`);
  const { largura, altura } = FORMATOS[c.formato];
  const ultimo = indice === c.slides.length - 1;
  const base = s.tipo === "capa" ? 120 : s.tipo === "cta" ? 104 : 84;
  const titulo = s.titulo ? `<${s.tipo === "capa" ? "h1" : "h2"} style="font-size:${tamanhoDoTitulo(s.titulo, base)}px">${comDestaque(s.titulo)}</${s.tipo === "capa" ? "h1" : "h2"}>` : "";
  const corpo = s.texto ? `<p class="corpo" style="font-size:${tamanhoDoCorpo(s.texto, s.tipo === "capa" ? 48 : 52)}px">${comDestaque(s.texto)}</p>` : "";
  const itens = s.tipo === "lista" && s.itens.length
    ? s.itens.map((t, i) => `<div class="item"><div class="num">${i + 1}</div><span class="t" style="font-size:${tamanhoDoCorpo(t, 48)}px">${comDestaque(t)}</span></div>`).join("")
    : "";
  const botao = s.tipo === "cta" && s.destaque ? `<div class="botao">${comDestaque(s.destaque)}</div>` : "";
  const barra = s.tipo === "conteudo" || s.tipo === "lista" ? '<div class="barra"></div>' : "";
  const layout: Layout = s.imagem && s.tipo !== "lista" ? s.layout : "texto";
  const img = s.imagem ? ` style="--img:url('${escaparHtml(o.urlDaImagem(s.imagem))}')"` : "";
  const num = String(indice + 1).padStart(2, "0");
  const classes = ["slide", layout === "texto" ? (s.imagem ? "com-imagem" : "") : layout].filter(Boolean).join(" ");
  const miolo =
    layout === "imagem-topo" ? `<div class="foto"></div>${titulo}${corpo}${botao}`
    : layout === "exemplo" ? `${titulo}<div class="moldura"><div class="etiqueta">${escaparHtml(s.rotulo || "Exemplo")}</div></div>${corpo}${botao}`
    : `${barra}${titulo}${corpo}${itens}${botao}`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=${largura}"><style>${css(o, largura, altura, "#0b0d12")}${c.tema ? cssDoTema(c.tema) : ""}</style></head><body>
<div class="${classes}"${img}>
${c.marca ? `<div class="marca">${escaparHtml(c.marca)}</div>` : ""}${miolo}
<div class="pagina">${num} / ${String(c.slides.length).padStart(2, "0")}</div>${ultimo ? "" : '<div class="seta">→</div>'}
</div></body></html>`;
}

/** Todos os slides em um HTML para imprimir em PDF (uma página por slide). */
export function htmlPdf(c: Carrossel, o: OpcoesHtml): string {
  const { largura, altura } = FORMATOS[c.formato];
  const paginas = c.slides.map((_, i) => {
    const h = htmlSlide(c, i, o);
    const estilo = /<style>([\s\S]*?)<\/style>/.exec(h)![1];
    const corpo = /<body>([\s\S]*)<\/body>/.exec(h)![1];
    return { estilo, corpo };
  });
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
@page{size:${largura}px ${altura}px;margin:0}
${paginas[0]?.estilo ?? ""}
html,body{height:auto}
.pg{width:${largura}px;height:${altura}px;page-break-after:always;break-after:page;overflow:hidden}
</style></head><body>${paginas.map((p) => `<div class="pg">${p.corpo}</div>`).join("")}</body></html>`;
}

/** Slide novo, já com um valor sensato para o tipo. */
export function slideNovo(tipo: TipoSlide = "conteudo"): Slide {
  return SlideSchema.parse({ tipo });
}

/** Problemas que o usuário deve ver antes de exportar. */
export function avisosDoCarrossel(c: Carrossel): string[] {
  const a: string[] = [];
  if (!c.slides.length) a.push("O carrossel não tem slides.");
  c.slides.forEach((s, i) => {
    const n = `Slide ${i + 1}`;
    if (!s.titulo && !s.texto && !s.itens.length) a.push(`${n} está vazio.`);
    if (/\[[^\]]*\]/.test(`${s.titulo} ${s.texto} ${s.itens.join(" ")} ${s.destaque}`)) a.push(`${n} ainda tem [colchetes] para preencher.`);
    if (s.layout !== "texto" && s.tipo !== "lista" && !s.imagem) a.push(`${n}: o layout "${s.layout}" precisa de uma imagem.`);
    if (s.tipo === "lista" && s.itens.length < 2) a.push(`${n} é uma lista com menos de 2 itens.`);
    if (s.titulo.length > 90) a.push(`${n}: título muito longo (${s.titulo.length} caracteres): fica pequeno no celular.`);
  });
  if (c.slides.length > 10) a.push("O Instagram aceita até 20 slides, mas carrosséis com mais de 10 perdem leitores.");
  return a;
}

export const ACOES_TEXTO = ["gerar", "encurtar", "direto", "corrigir", "livre"] as const;
export type AcaoTexto = (typeof ACOES_TEXTO)[number];
export const ROTULO_ACAO_TEXTO: Record<AcaoTexto, string> = {
  gerar: "Gerar texto",
  encurtar: "Mais curto",
  direto: "Mais direto",
  corrigir: "Corrigir erros",
  livre: "Pedir do meu jeito",
};

export const TextoSchema = z.object({
  titulo: z.string(),
  texto: z.string(),
  itens: z.array(z.string()),
  destaque: z.string(),
});
export type TextoDoSlide = z.infer<typeof TextoSchema>;

/** Aplica o texto gerado ao slide, respeitando o tipo (campos que não se aplicam ficam como estão). */
export function aplicarTexto(s: Slide, t: TextoDoSlide): Slide {
  const novo: Slide = { ...s, titulo: t.titulo.trim() || s.titulo };
  if (s.tipo === "lista") novo.itens = t.itens.map((i) => i.trim()).filter(Boolean).slice(0, 8);
  else novo.texto = t.texto.trim();
  if (s.tipo === "cta" && t.destaque.trim()) novo.destaque = t.destaque.trim();
  return novo;
}
