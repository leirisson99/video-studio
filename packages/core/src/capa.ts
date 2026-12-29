import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import type { Estilo } from "./estilo.js";
import { cartaoDoQuadro } from "./estilo-meta.js";
import type { Segmento } from "./legendas.js";
import { pedirJson } from "./motor.js";
import { enquadrar, esc, formatarTitulo, linhasHtml } from "./projeto.js";
import { QUADRO_RETRATO, resolucaoDe, type Quadro } from "./formato-meta.js";

/* ───────────── candidatos ───────────── */

export interface Candidatos {
  tempos: number[];
  inicio: number;
  passo: number;
}

/**
 * Instantes do vídeo editado onde procurar o frame da capa: o primeiro bloco gravado (o gancho,
 * onde o rosto aparece olhando para a câmera), até `max` frames.
 */
export function candidatosDaCapa(segmentos: Segmento[], max = 20): Candidatos {
  if (!segmentos.length) throw new Error("Sem trechos para escolher a capa.");
  const bloco = segmentos[0].bloco;
  const doBloco = segmentos.filter((s) => s.bloco === bloco);
  const inicio = doBloco[0].destinoInicio;
  const ult = doBloco[doBloco.length - 1];
  const fim = ult.destinoInicio + (ult.origemFim - ult.origemInicio);
  const passo = Math.max(0.25, Math.ceil(((fim - inicio) / max) * 100) / 100);
  const tempos: number[] = [];
  for (let t = inicio; t < fim - 0.05 && tempos.length < max; t += passo) tempos.push(Math.round(t * 1000) / 1000);
  return { tempos, inicio, passo };
}

const FONTES = [
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
  "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
  "C:/Windows/Fonts/arialbd.ttf",
];

/** Grade numerada (esquerda→direita, cima→baixo) dos frames candidatos. */
export function montarGrade(video: string, c: Candidatos, saida: string, colunas = 5): { arquivo: string; frames: number } {
  const linhas = Math.ceil(c.tempos.length / colunas);
  const fonte = FONTES.find(existsSync);
  const rotulo = fonte
    ? `,drawtext=fontfile='${fonte}':text='%{eif\\:n+1\\:d}':x=8:y=8:fontsize=36:fontcolor=white:box=1:boxcolor=black@0.75:boxborderw=6`
    : "";
  const r = spawnSync(
    "ffmpeg",
    [
      // -t limita a grade à janela dos candidatos: sem isso o tile segue pegando frames depois do gancho
      "-y", "-v", "error", "-ss", String(c.inicio), "-t", String(Math.round(c.tempos.length * c.passo * 1000) / 1000), "-i", video,
      "-vf", `fps=1/${c.passo},scale=270:480${rotulo},tile=${colunas}x${linhas}`,
      "-frames:v", "1", saida,
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`ffmpeg falhou ao montar a grade: ${r.stderr}`);
  return { arquivo: saida, frames: c.tempos.length };
}

/* ───────────── escolha pelo Claude ───────────── */

export const EscolhaCapaSchema = z.object({
  frame: z.number().int().min(1).describe("Número do frame escolhido (como rotulado na grade)"),
  motivo: z.string().describe("Por que este frame"),
});

export function promptDaCapa(arquivo: string, frames: number, colunas = 5): string {
  return `Leia a imagem ${arquivo}. É uma grade de ${frames} frames de um vídeo vertical, ${colunas} por linha, numerados de 1 a ${frames} (esquerda→direita, cima→baixo; o número está no canto de cada frame).

Escolha o melhor frame para a CAPA do vídeo. Critérios, em ordem:
1. A pessoa olha diretamente para a câmera (olhos na lente, não para o lado, para cima ou para baixo).
2. Olhos abertos (não no meio de um piscar).
3. Boca fechada ou em expressão neutra/leve, nunca no meio de uma palavra com a boca aberta ou torta.
4. Nítido, sem borrão de movimento.
5. Rosto inteiro, centralizado, sem objeto na frente.
Se nenhum for bom, escolha o menos ruim e diga isso em "motivo". Responda só com o JSON.`;
}

export async function escolherFrameDaCapa(
  grade: { arquivo: string; frames: number },
  dirLeitura: string,
  opts: { modelo?: string; instrucoes?: string } = {},
): Promise<{ frame: number; motivo: string; custoUsd: number }> {
  const r = await pedirJson(promptDaCapa(grade.arquivo, grade.frames), EscolhaCapaSchema, { ...opts, lerDe: dirLeitura, etapa: "capa" });
  if (r.dados.frame > grade.frames) throw new Error(`O Claude escolheu o frame ${r.dados.frame}, mas só há ${grade.frames}.`);
  return { ...r.dados, custoUsd: r.custoUsd ?? 0 };
}

/* ───────────── composição da capa ───────────── */

/** Maior fonte (60–104) em que o cartão cabe na altura máxima, para o texto não descer até o rosto. */
export function tamanhoDaCapa(linhas: string[], larguraUtil = 872, alturaMax = 400): number {
  for (let t = 104; t >= 60; t -= 4) {
    const nLinhas = linhas.reduce((s, l) => s + Math.max(1, Math.ceil((l.length * 0.62 * t) / larguraUtil)), 0);
    if (nLinhas * t * 1.08 + 68 <= alturaMax) return t;
  }
  return 60;
}

export function htmlCapa(p: { texto: string; frame: string; larguraBruto: number; alturaBruto: number; estilo: Estilo; topo?: number; quadro?: Quadro }): string {
  const f = formatarTitulo(p.texto);
  const tamanho = tamanhoDaCapa(f.linhas.map((l) => l.texto));
  const Q = p.quadro ?? QUADRO_RETRATO;
  const v = enquadrar(p.larguraBruto, p.alturaBruto, p.estilo, Q);
  const cartao = cartaoDoQuadro(Q);
  const { cores: c } = p.estilo;
  return `<!doctype html>
<html lang="pt-BR" data-resolution="${resolucaoDe(Q)}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${Q.largura}, height=${Q.altura}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: ${Q.largura}px; height: ${Q.altura}px; overflow: hidden; background: #000; }
      #root { position: relative; width: ${Q.largura}px; height: ${Q.altura}px; overflow: hidden; font-family: "${p.estilo.fonte}", sans-serif; color: ${c.texto}; }
      #foto { position: absolute; left: ${v.esquerda ?? 0}px; top: ${v.topo}px; width: ${v.largura}px; height: ${v.altura}px; object-fit: cover; }
      #cartao { position: absolute; left: ${cartao.esquerda}px; top: ${p.topo ?? (Q.largura > Q.altura ? 110 : 190)}px; width: ${cartao.largura}px; border-radius: 36px; padding: 34px 44px; background: ${c.vidro}; backdrop-filter: blur(18px); }
      .big { font-weight: 800; text-align: center; line-height: 1.08; font-size: ${tamanho}px; }
      .big .ln { text-wrap: balance; }
      .acc { color: ${c.acento}; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="1" data-width="${Q.largura}" data-height="${Q.altura}" data-no-timeline>
      <img id="foto" class="clip" src="${esc(p.frame)}" data-start="0" data-duration="1" data-track-index="0" alt="" />
      <div id="cartao" class="clip" data-start="0" data-duration="1" data-track-index="1"><div class="big">${linhasHtml(f.linhas)}</div></div>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;
}

export function escreverProjetoCapa(dir: string, html: string) {
  mkdirSync(join(dir, "assets"), { recursive: true });
  writeFileSync(join(dir, "index.html"), html);
  writeFileSync(join(dir, "hyperframes.json"), JSON.stringify({ $schema: "https://hyperframes.heygen.com/schema/hyperframes.json", paths: { blocks: "compositions", components: "compositions/components", assets: "assets" }, media: { autoProxy: true } }, null, 2) + "\n");
  writeFileSync(join(dir, "meta.json"), JSON.stringify({ id: "capa", name: "capa", createdAt: new Date().toISOString() }, null, 2) + "\n");
}

/** Extrai um frame na resolução de exibição (largura do quadro, Lanczos). */
export function extrairFrame(video: string, tempo: number, saida: string, largura = 1080): void {
  mkdirSync(dirname(saida), { recursive: true });
  const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-ss", String(tempo), "-i", video, "-frames:v", "1", "-vf", `scale=${largura}:-2:flags=lanczos`, saida], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg falhou ao extrair o frame: ${r.stderr}`);
}
