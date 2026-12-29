import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { carrosselPaths, localizarChrome } from "./carrossel-io.js";
import { pedirJson } from "./motor.js";

const MAX_SVG = 60_000;
/** Só formas e degradês. Nada de texto, imagens, scripts, links ou estilos externos. */
const TAGS_OK = new Set(["svg", "g", "defs", "lineargradient", "radialgradient", "stop", "rect", "circle", "ellipse", "line", "polyline", "polygon", "path", "clippath", "title", "desc"]);

/** Confere que o SVG devolvido pelo Claude é só desenho. Lança erro se tiver algo além disso. */
export function sanearSvg(bruto: string): string {
  const svg = bruto.trim().replace(/^```(?:svg|xml)?\s*|\s*```$/g, "").trim();
  if (svg.length > MAX_SVG) throw new Error("O desenho veio grande demais. Tente de novo com um pedido mais simples.");
  if (!/^<svg[\s>]/i.test(svg) || !/<\/svg>\s*$/i.test(svg)) throw new Error("O Claude não devolveu um SVG completo.");
  if (!/viewBox\s*=/i.test(svg)) throw new Error("O SVG veio sem viewBox.");
  for (const m of svg.matchAll(/<\/?\s*([a-zA-Z][\w:-]*)/g)) {
    if (!TAGS_OK.has(m[1].toLowerCase())) throw new Error(`O desenho usa um elemento não permitido (<${m[1]}>). Tente de novo.`);
  }
  if (/\son\w+\s*=|javascript:|data:|@import|href\s*=|<!\[CDATA|<!ENTITY|<!DOCTYPE/i.test(svg)) throw new Error("O desenho tem conteúdo não permitido. Tente de novo.");
  if (/url\(\s*['"]?\s*(?!#)/i.test(svg)) throw new Error("O desenho aponta para arquivos externos. Tente de novo.");
  return svg;
}

const SvgSchema = z.object({ svg: z.string(), resumo: z.string() });

export interface PedidoDeImagem {
  descricao: string;
  /** texto do slide, para dar contexto */
  contexto?: string;
  largura: number;
  altura: number;
  cores: { fundo: string; acento: string; texto: string };
}

export function promptDeIlustracao(p: PedidoDeImagem): string {
  return `Desenhe uma ilustração em SVG para um slide de carrossel de Instagram/LinkedIn.

O que desenhar: "${p.descricao.slice(0, 400)}"
${p.contexto ? `Contexto do slide (só para entender o assunto): "${p.contexto.slice(0, 300)}"\n` : ""}
Regras (obrigatórias):
- Resposta em "svg": um único <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.largura} ${p.altura}" width="${p.largura}" height="${p.altura}">…</svg>.
- Estilo: vetorial plano, formas geométricas simples e limpas, composição clara com um elemento principal. Bonito e legível em tamanho pequeno.
- Paleta: fundo ${p.cores.fundo}, destaque ${p.cores.acento}, claro ${p.cores.texto}, mais tons neutros e transparências dessas cores. Pinte o fundo inteiro com um <rect>.
- NÃO escreva texto, letras, números, logotipos, marcas nem rostos de pessoas reais. Sem dados inventados.
- Só estes elementos: svg, g, defs, linearGradient, radialGradient, stop, rect, circle, ellipse, line, polyline, polygon, path, clipPath. Sem <text>, <image>, <use>, <filter>, <style>, <script>, links nem url() para fora do arquivo (url(#id) para degradês é permitido).
- Deixe uma margem de ~8% nas bordas para o slide não cortar o desenho.
- "resumo": uma frase curta em português dizendo o que foi desenhado.

Responda só com o JSON pedido.`;
}

export function nomeDeIlustracao(descricao: string): string {
  const base = descricao.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "ilustracao";
  return `ilustracao-${base}`;
}

/**
 * Desenha uma ilustração com o Claude (SVG), converte em PNG e guarda em workspace/imagens/carrosseis/.
 * Devolve o caminho relativo a workspace/imagens, como as imagens enviadas.
 */
export async function gerarIlustracao(p: PedidoDeImagem, raiz = process.cwd(), opts: { modelo?: string; instrucoes?: string } = {}): Promise<{ caminho: string; resumo: string; custoUsd?: number }> {
  if (!p.descricao.trim()) throw new Error("Descreva o que desenhar.");
  const chrome = localizarChrome();
  if (!chrome) throw new Error("Chrome não encontrado. Rode `npx hyperframes browser ensure` ou defina VIDEOS_CHROME.");
  const r = await pedirJson(promptDeIlustracao(p), SvgSchema, { modelo: opts.modelo, instrucoes: opts.instrucoes, timeoutMs: 240_000 });
  const svg = sanearSvg(r.dados.svg);

  const dir = join(carrosselPaths("x", raiz).imagens, "carrosseis");
  mkdirSync(dir, { recursive: true });
  const base = nomeDeIlustracao(p.descricao);
  let nome = `${base}.png`;
  for (let n = 2; existsSync(join(dir, nome)); n++) nome = `${base}-${n}.png`;

  const tmp = join(dir, `.tmp-${Date.now()}.html`);
  writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:${/^#[0-9a-f]{3,8}$/i.test(p.cores.fundo) ? p.cores.fundo : "#0b0d12"}}svg{display:block;width:${p.largura}px;height:${p.altura}px}</style>${svg}`);
  const saida = join(dir, nome);
  try {
    spawnSync(chrome, ["--no-sandbox", "--hide-scrollbars", "--force-device-scale-factor=1", `--window-size=${p.largura},${p.altura}`, `--screenshot=${saida}`, pathToFileURL(tmp).href], { encoding: "utf8", timeout: 60_000 });
  } finally {
    rmSync(tmp, { force: true });
  }
  if (!existsSync(saida)) throw new Error("Não consegui transformar o desenho em imagem.");
  return { caminho: `carrosseis/${nome}`, resumo: r.dados.resumo, custoUsd: r.custoUsd };
}
