import { z } from "zod";
import { QUADRO_RETRATO, type Quadro } from "./formato-meta.js";

export const POSICOES_LEGENDA = ["topo", "meio", "inferior", "personalizada"] as const;
export const POSICOES_TELA = ["auto", "topo", "inferior", "personalizada"] as const;
export type PosicaoLegenda = (typeof POSICOES_LEGENDA)[number];
export type PosicaoTela = (typeof POSICOES_TELA)[number];

/** Guia visual da série (o serie-estilo.md em forma de dados). Tudo tem padrão; o usuário sobrescreve o que quiser. */
export const EstiloSchema = z.object({
  fonte: z.string().default("Montserrat"),
  cores: z
    .object({
      vidro: z.string().default("rgba(12,14,20,.72)"),
      texto: z.string().default("#FFFFFF"),
      acento: z.string().default("#FFD60A"),
      fundoLegenda: z.string().default("rgba(0,0,0,.42)"),
      opacidadeInativo: z.number().default(0.45),
    })
    .default({}),
  video: z
    .object({
      /** Deslocamento vertical do bruto: sobe o rosto e deixa o topo livre para o texto da tela. */
      topo: z.number().default(-440),
      /** Quando o texto atrás da pessoa precisa de espaço acima da cabeça, o vídeo desce sozinho o necessário. */
      alturaAuto: z.boolean().default(true),
      punchIn: z.number().default(1.07),
      origemX: z.number().default(540),
      origemY: z.number().default(860),
    })
    .default({}),
  telas: z
    .object({
      /** "auto" põe o texto da tela do lado oposto ao da legenda. "personalizada" usa topoTitulo/topoLista. */
      posicao: z.enum(POSICOES_TELA).default("auto"),
      topoTitulo: z.number().default(300),
      topoLista: z.number().default(300),
      entrada: z.number().default(0.4),
      saida: z.number().default(0.35),
      tamanhoLista: z.number().default(44),
      /** Um cartão parado "morre" depois de uns segundos. */
      duracaoMaxTitulo: z.number().default(9),
    })
    .default({}),
  legendas: z
    .object({
      /** Onde a legenda fica. "personalizada" usa o `topo` em pixels. */
      posicao: z.enum(POSICOES_LEGENDA).default("topo"),
      topo: z.number().default(1215),
      tamanho: z.number().default(64),
      maxPalavras: z.number().default(4),
    })
    .default({}),
  audio: z.object({ lufs: z.number().default(-14), picoDb: z.number().default(-1.5) }).default({}),
});
export type Estilo = z.infer<typeof EstiloSchema>;

export const ESTILO_PADRAO: Estilo = EstiloSchema.parse({});


/* ───────────── layout (tudo em pixels num quadro de 1080x1920) ───────────── */

/** Área que Reels, TikTok e Shorts deixam livre (a mesma que o `hyperframes check` confere): de 288 a 1248 px de cima para baixo. */
export const ZONA_SEGURA = { topo: 288, base: 1248 } as const;
const LEGENDA_TOPO = 300;
const LEGENDA_INFERIOR = 1130;
const TELA_TOPO = 300;
const TELA_INFERIOR_TITULO = 900;
const TELA_INFERIOR_LISTA = 760;
/** Alturas estimadas, só para avisar de sobreposição. */
const ALTURA_TITULO = 330;
const ALTURA_LISTA = 480;

export const alturaDaLegenda = (tamanho: number) => Math.round(tamanho * 1.1 + 36);

const ehPaisagem = (q: Quadro) => q.largura > q.altura;
/** Em paisagem não há interface de app por cima: só uma margem de segurança. */
const MARGEM_PAISAGEM_TOPO = 80;
const MARGEM_PAISAGEM_BASE = 100;
const ALTURA_TITULO_PAISAGEM = 250;
const ALTURA_LISTA_PAISAGEM = 400;
const limitar = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b));

/** Faixa onde texto e legenda ficam (em px do quadro). Retrato: a zona livre da interface do app. */
export function zonaDoQuadro(q: Quadro = QUADRO_RETRATO): { topo: number; base: number } {
  return ehPaisagem(q) ? { topo: MARGEM_PAISAGEM_TOPO, base: q.altura - MARGEM_PAISAGEM_BASE } : ZONA_SEGURA;
}

/** Largura e posição do cartão de texto da tela: retrato 960 px com 60 de cada lado; paisagem até 1300 px, centrado. */
export function cartaoDoQuadro(q: Quadro = QUADRO_RETRATO): { esquerda: number; largura: number } {
  const largura = Math.min(1300, q.largura - 120);
  return { esquerda: Math.round((q.largura - largura) / 2), largura };
}

export function topoDaLegenda(e: Pick<Estilo, "legendas">, q: Quadro = QUADRO_RETRATO): number {
  const { posicao, topo, tamanho } = e.legendas;
  const alt = alturaDaLegenda(tamanho);
  if (ehPaisagem(q)) {
    if (posicao === "topo") return MARGEM_PAISAGEM_TOPO;
    if (posicao === "meio") return Math.round(q.altura / 2 - alt / 2);
    if (posicao === "inferior") return q.altura - MARGEM_PAISAGEM_BASE - alt;
    return limitar(topo, 0, q.altura - alt);
  }
  if (posicao === "topo") return LEGENDA_TOPO;
  if (posicao === "meio") return Math.round(960 - alt / 2);
  if (posicao === "inferior") return LEGENDA_INFERIOR;
  return topo;
}

export function posicaoDasTelas(e: Pick<Estilo, "legendas" | "telas">): "topo" | "inferior" | "personalizada" {
  const p = e.telas.posicao;
  if (p !== "auto") return p;
  return e.legendas.posicao === "topo" ? "inferior" : "topo";
}

export function topoDasTelas(e: Pick<Estilo, "legendas" | "telas">, q: Quadro = QUADRO_RETRATO): { titulo: number; lista: number } {
  const p = posicaoDasTelas(e);
  if (ehPaisagem(q)) {
    const base = q.altura - MARGEM_PAISAGEM_BASE;
    if (p === "topo") return { titulo: MARGEM_PAISAGEM_TOPO, lista: MARGEM_PAISAGEM_TOPO };
    if (p === "inferior") return { titulo: base - ALTURA_TITULO_PAISAGEM, lista: base - ALTURA_LISTA_PAISAGEM };
    return { titulo: limitar(e.telas.topoTitulo, 0, base - ALTURA_TITULO_PAISAGEM), lista: limitar(e.telas.topoLista, 0, base - ALTURA_LISTA_PAISAGEM) };
  }
  if (p === "topo") return { titulo: TELA_TOPO, lista: TELA_TOPO };
  if (p === "inferior") return { titulo: TELA_INFERIOR_TITULO, lista: TELA_INFERIOR_LISTA };
  return { titulo: e.telas.topoTitulo, lista: e.telas.topoLista };
}

/** Avisos em português sobre o layout escolhido. Não bloqueia nada: a pessoa decide. */
export function avisosDeLayout(e: Estilo, q: Quadro = QUADRO_RETRATO): string[] {
  const avisos: string[] = [];
  const zona = zonaDoQuadro(q);
  const lt = topoDaLegenda(e, q);
  const lb = lt + alturaDaLegenda(e.legendas.tamanho);
  if (lt < zona.topo) avisos.push("A legenda começa na faixa de cima, que o app (Reels, Shorts) cobre com a interface.");
  if (lb > zona.base) avisos.push("A legenda termina na faixa de baixo, que o app cobre com a interface.");
  const t = topoDasTelas(e, q);
  for (const [nome, topo, altura] of [["título", t.titulo, ehPaisagem(q) ? ALTURA_TITULO_PAISAGEM : ALTURA_TITULO], ["lista", t.lista, ehPaisagem(q) ? ALTURA_LISTA_PAISAGEM : ALTURA_LISTA]] as const) {
    const o = nome === "lista" ? "A" : "O";
    if (topo < zona.topo) avisos.push(`${o} ${nome} do texto da tela começa na faixa de cima do app.`);
    if (topo + altura > zona.base) avisos.push(`${o} ${nome} do texto da tela pode passar para a faixa de baixo do app.`);
    if (topo < lb && lt < topo + altura) avisos.push(`A legenda pode cobrir ${o.toLowerCase()} ${nome} do texto da tela. Mude a posição de um dos dois.`);
  }
  return avisos;
}
