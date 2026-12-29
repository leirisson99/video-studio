import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { z } from "zod";
import { pedirJson } from "./motor.js";
import { sondar } from "./corte.js";
import { workspacePaths } from "./workspace.js";
import { VisualSchema } from "./estilo-visual-meta.js";

/**
 * Perfil de estilo a partir de um vídeo de referência.
 * O sistema MEDE o vídeo (ritmo, cortes, pausas, volume, cor) e, se a pessoa quiser, pede ao Claude
 * que descreva o que se vê (legendas, enquadramento). Guarda só números e descrições, nunca o vídeo
 * nem a fala dele. Serve como alvo de ritmo; não copia conteúdo.
 */

const MAX_SEG_ANALISE = 300;

export const MedidasSchema = z.object({
  duracao: z.number(),
  analisado: z.number().describe("segundos analisados (limite de 5 min)"),
  largura: z.number(),
  altura: z.number(),
  fps: z.number(),
  formato: z.enum(["vertical", "horizontal", "quadrado"]),
  cortes: z.number().describe("trocas de plano detectadas (estimativa)"),
  cortesPorMinuto: z.number(),
  duracaoMediaPlano: z.number(),
  primeiroCorte: z.number().nullable().describe("segundos até a primeira troca (ritmo do gancho)"),
  temAudio: z.boolean(),
  proporcaoSilencio: z.number().nullable(),
  pausasPorMinuto: z.number().nullable().describe("pausas acima de 0,4 s"),
  volumeLufs: z.number().nullable(),
  brilho: z.number().describe("0 a 1"),
  saturacao: z.number().describe("0 a 1"),
  coresDominantes: z.array(z.string()),
});
export type Medidas = z.infer<typeof MedidasSchema>;

export const DescricaoSchema = z.object({
  resumo: z.string().describe("uma frase sobre o estilo geral"),
  legendas: z.string().describe("posição, tamanho, quantas palavras por vez, destaque; ou 'sem legendas'"),
  textoNaTela: z.string().describe("títulos e textos além das legendas: onde, quando, como entram; ou 'nenhum'"),
  enquadramento: z.string().describe("pessoa de frente, tela, b-roll; distância da câmera; punch-ins"),
  transicoes: z.string().describe("tipo de corte ou transição entre planos"),
});
export type Descricao = z.infer<typeof DescricaoSchema>;

export const PerfilEstiloSchema = z.object({
  id: z.string(),
  nome: z.string(),
  ativo: z.boolean().default(false),
  criadoEm: z.string(),
  origem: z.string().describe("só o nome do arquivo analisado"),
  medidas: MedidasSchema,
  descricao: DescricaoSchema.optional(),
  /** Como este estilo muda o visual do episódio (legendas, texto da tela, cor de destaque, efeitos). Gerado a pedido. */
  visual: VisualSchema.optional(),
  custoUsd: z.number().optional(),
  /** Veio da galeria de estilos prontos: o ritmo é um alvo, não uma medida de vídeo. */
  pronto: z.boolean().optional(),
});
export type PerfilEstilo = z.infer<typeof PerfilEstiloSchema>;
const IndiceSchema = z.object({ perfis: z.array(PerfilEstiloSchema).default([]) });

/* ───────── leitura dos números do ffmpeg (funções puras) ───────── */

export function parseCenas(stderr: string): number[] {
  return [...stderr.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1])).filter((t) => t > 0.05).sort((a, b) => a - b);
}

export function parseSilenciosDaMedicao(stderr: string, analisado: number): { proporcao: number; pausas: number } {
  const inicios = [...stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, Number(m[1])));
  const fins = [...stderr.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map((m) => ({ fim: Number(m[1]), dur: Number(m[2]) }));
  let total = fins.reduce((s, f) => s + f.dur, 0);
  // silêncio que vai até o fim do trecho não tem "silence_end"
  if (inicios.length > fins.length) total += Math.max(0, analisado - inicios[inicios.length - 1]);
  return { proporcao: analisado > 0 ? Math.min(1, total / analisado) : 0, pausas: inicios.length };
}

export function parseLufs(stderr: string): number | null {
  const i = stderr.lastIndexOf("Integrated loudness");
  if (i < 0) return null;
  const m = /I:\s+(-?[\d.]+)\s+LUFS/.exec(stderr.slice(i));
  return m ? Number(m[1]) : null;
}

const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Brilho, saturação e cores dominantes a partir de pixels RGB (3 bytes por pixel). */
export function analisarPixels(buf: Uint8Array): { brilho: number; saturacao: number; cores: string[] } {
  const n = Math.floor(buf.length / 3);
  if (!n) return { brilho: 0, saturacao: 0, cores: [] };
  let luz = 0;
  let sat = 0;
  const bins = new Map<number, { c: number; r: number; g: number; b: number }>();
  for (let i = 0; i < n; i++) {
    const r = buf[i * 3], g = buf[i * 3 + 1], b = buf[i * 3 + 2];
    luz += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat += mx === 0 ? 0 : (mx - mn) / mx;
    const k = (r >> 6) * 16 + (g >> 6) * 4 + (b >> 6);
    const e = bins.get(k) ?? { c: 0, r: 0, g: 0, b: 0 };
    e.c++; e.r += r; e.g += g; e.b += b;
    bins.set(k, e);
  }
  const cores = [...bins.values()].sort((a, b) => b.c - a.c).slice(0, 3).map((e) => hex(e.r / e.c, e.g / e.c, e.b / e.c));
  return { brilho: Math.round((luz / n) * 100) / 100, saturacao: Math.round((sat / n) * 100) / 100, cores };
}

const arred = (n: number, c = 2) => Math.round(n * 10 ** c) / 10 ** c;

function ffmpeg(args: string[], opts: { binario?: boolean } = {}) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...args], { encoding: opts.binario ? "buffer" : "utf8", maxBuffer: 256 * 1024 * 1024 });
  return r;
}

/* ───────── medição ───────── */

export function medirReferencia(arquivo: string): Medidas {
  if (!existsSync(arquivo) || !statSync(arquivo).isFile()) throw new Error(`Arquivo não encontrado: ${arquivo}`);
  const info = sondar(arquivo);
  const analisado = Math.min(info.duracao, MAX_SEG_ANALISE);
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,r_frame_rate", "-of", "json", arquivo], { encoding: "utf8" });
  const streams: { codec_type: string; r_frame_rate?: string }[] = probe.status === 0 ? JSON.parse(probe.stdout).streams : [];
  const temAudio = streams.some((s) => s.codec_type === "audio");
  const [a, b] = (streams.find((s) => s.codec_type === "video")?.r_frame_rate ?? "30/1").split("/").map(Number);
  const fps = b ? arred(a / b, 1) : 30;

  const cenas = ffmpeg(["-t", String(analisado), "-i", arquivo, "-an", "-vf", "select='gt(scene,0.25)',showinfo", "-f", "null", "-"]);
  const tempos = parseCenas(String(cenas.stderr));

  let silencio: { proporcao: number; pausas: number } | null = null;
  let lufs: number | null = null;
  if (temAudio) {
    const au = ffmpeg(["-t", String(analisado), "-i", arquivo, "-vn", "-af", "silencedetect=noise=-35dB:d=0.4,ebur128=peak=none", "-f", "null", "-"]);
    const err = String(au.stderr);
    silencio = parseSilenciosDaMedicao(err, analisado);
    lufs = parseLufs(err);
  }

  // 12 frames espalhados, 16x16, para brilho/saturação/cores
  const quadros = 12;
  const px = ffmpeg(["-t", String(analisado), "-i", arquivo, "-an", "-vf", `fps=${quadros}/${Math.max(analisado, 1)},scale=16:16:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { binario: true });
  const cor = analisarPixels(px.status === 0 ? new Uint8Array(px.stdout as Buffer) : new Uint8Array());

  const planos = tempos.length + 1;
  const razao = info.largura / info.altura;
  return MedidasSchema.parse({
    duracao: arred(info.duracao),
    analisado: arred(analisado),
    largura: info.largura,
    altura: info.altura,
    fps,
    formato: razao < 0.7 ? "vertical" : razao > 1.3 ? "horizontal" : "quadrado",
    cortes: tempos.length,
    cortesPorMinuto: arred((tempos.length / analisado) * 60, 1),
    duracaoMediaPlano: arred(analisado / planos),
    primeiroCorte: tempos.length ? arred(tempos[0]) : null,
    temAudio,
    proporcaoSilencio: silencio ? arred(silencio.proporcao) : null,
    pausasPorMinuto: silencio ? arred((silencio.pausas / analisado) * 60, 1) : null,
    volumeLufs: lufs,
    brilho: cor.brilho,
    saturacao: cor.saturacao,
    coresDominantes: cor.cores,
  });
}

/* ───────── descrição pelo Claude (opcional, usa o plano da pessoa) ───────── */

export function promptDaDescricao(arquivoGrade: string, frames: number, m: Medidas): string {
  return `Leia a imagem ${arquivoGrade}. É uma grade de ${frames} frames, em ordem cronológica (esquerda→direita, cima→baixo), de um vídeo ${m.formato} de ${Math.round(m.duracao)}s usado como REFERÊNCIA DE ESTILO de edição.

Descreva só o que se VÊ sobre a forma da edição, em português, de forma curta e objetiva:
- resumo: o estilo geral em uma frase;
- legendas: posição na tela, tamanho, quantas palavras por vez, como destaca a palavra atual (ou "sem legendas");
- textoNaTela: títulos e textos além das legendas, onde ficam e como parecem entrar (ou "nenhum");
- enquadramento: pessoa de frente, gravação de tela, b-roll, distância da câmera, punch-ins;
- transicoes: corte seco, jump cut, zoom, efeito.
Não transcreva nem copie as frases escritas no vídeo, não identifique pessoas e não invente o que não aparece. Se algo não der para ver, diga "não dá para ver". Responda só com o JSON.`;
}

function montarGradeDeEstilo(video: string, duracao: number, saida: string, frames = 15, colunas = 5): number {
  const linhas = Math.ceil(frames / colunas);
  const r = ffmpeg(["-y", "-v", "error", "-i", video, "-vf", `fps=${frames}/${Math.max(duracao, 1)},scale=320:-2,tile=${colunas}x${linhas}`, "-frames:v", "1", saida]);
  if (r.status !== 0) throw new Error(`ffmpeg falhou ao montar a grade: ${r.stderr}`);
  return frames;
}

export async function descreverReferencia(arquivo: string, m: Medidas, opts: { modelo?: string } = {}) {
  const pasta = mkdtempSync(join(tmpdir(), "estilo-"));
  try {
    const grade = join(pasta, "grade.png");
    const frames = montarGradeDeEstilo(arquivo, m.analisado, grade);
    const r = await pedirJson(promptDaDescricao(grade, frames, m), DescricaoSchema, { ...opts, lerDe: pasta, timeoutMs: 240_000 });
    return { descricao: r.dados, custoUsd: r.custoUsd };
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

/* ───────── armazenamento ───────── */

const arquivoIndice = (raiz: string) => join(workspacePaths(raiz).raiz, "estilos", "estilos.json");

export function listarEstilos(raiz = process.cwd()): PerfilEstilo[] {
  const f = arquivoIndice(raiz);
  if (!existsSync(f)) return [];
  try {
    return IndiceSchema.parse(JSON.parse(readFileSync(f, "utf8"))).perfis;
  } catch {
    return [];
  }
}
export function salvarEstilos(perfis: PerfilEstilo[], raiz: string) {
  mkdirSync(join(workspacePaths(raiz).raiz, "estilos"), { recursive: true });
  writeFileSync(arquivoIndice(raiz), JSON.stringify({ perfis }, null, 2) + "\n");
}

const slug = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "estilo";

/** Mede (e opcionalmente descreve) o vídeo e guarda o perfil. Nasce desativado. */
export async function criarEstiloDeReferencia(e: { arquivo: string; nome?: string; descrever?: boolean; modelo?: string }, raiz = process.cwd()): Promise<PerfilEstilo> {
  const medidas = medirReferencia(e.arquivo);
  let descricao: Descricao | undefined;
  let custoUsd: number | undefined;
  let aviso: string | undefined;
  if (e.descrever) {
    try {
      const d = await descreverReferencia(e.arquivo, medidas, { modelo: e.modelo });
      descricao = d.descricao;
      custoUsd = d.custoUsd;
    } catch (err) {
      aviso = err instanceof Error ? err.message : String(err);
    }
  }
  const nome = (e.nome?.trim() || basename(e.arquivo, extname(e.arquivo))).slice(0, 80);
  const perfis = listarEstilos(raiz);
  let id = slug(nome);
  for (let i = 2; perfis.some((p) => p.id === id); i++) id = `${slug(nome)}-${i}`;
  const perfil = PerfilEstiloSchema.parse({ id, nome, criadoEm: new Date().toISOString(), origem: basename(e.arquivo), medidas, descricao, custoUsd });
  salvarEstilos([...perfis, perfil], raiz);
  if (aviso) Object.assign(perfil, { aviso });
  return perfil;
}

/** Grava campos de um perfil (ex.: o visual gerado). */
export function atualizarEstilo(id: string, mudanca: Partial<Pick<PerfilEstilo, "visual">>, raiz = process.cwd()): PerfilEstilo {
  const perfis = listarEstilos(raiz);
  const p = perfis.find((x) => x.id === id);
  if (!p) throw new Error("Estilo não encontrado.");
  Object.assign(p, mudanca);
  salvarEstilos(perfis, raiz);
  return p;
}

/** Só um estilo fica ativo por vez; `null` desativa todos. */
export function ativarEstilo(id: string | null, raiz = process.cwd()): PerfilEstilo[] {
  const perfis = listarEstilos(raiz);
  if (id !== null && !perfis.some((p) => p.id === id)) throw new Error("Estilo não encontrado.");
  const novos = perfis.map((p) => ({ ...p, ativo: p.id === id }));
  salvarEstilos(novos, raiz);
  return novos;
}

export function excluirEstilo(id: string, raiz = process.cwd()) {
  const perfis = listarEstilos(raiz);
  if (!perfis.some((p) => p.id === id)) throw new Error("Estilo não encontrado.");
  salvarEstilos(perfis.filter((p) => p.id !== id), raiz);
}

/** Texto do estilo ativo para ir antes do prompt do plano de cortes. Vazio se não há estilo ativo. */
export function instrucoesDeEstilo(raiz = process.cwd()): string {
  const p = listarEstilos(raiz).find((x) => x.ativo);
  if (!p) return "";
  const m = p.medidas;
  const linhas = [
    `- Ritmo: cerca de ${m.cortesPorMinuto} trocas de plano por minuto (plano médio de ${m.duracaoMediaPlano}s).`,
    m.primeiroCorte !== null ? `- Gancho: a primeira troca vem em ~${m.primeiroCorte}s.` : "",
    m.pausasPorMinuto !== null ? `- Pausas: cerca de ${m.pausasPorMinuto} por minuto; ${Math.round((m.proporcaoSilencio ?? 0) * 100)}% do tempo em silêncio.` : "",
    p.descricao ? `- Enquadramento: ${p.descricao.enquadramento}` : "",
    p.descricao ? `- Transições: ${p.descricao.transicoes}` : "",
  ].filter(Boolean);
  return `## Estilo de referência: ${p.nome}
Estas medidas vêm de um vídeo de referência da pessoa. Use como ALVO de ritmo ao escolher o que manter e cortar: quanto mais trocas por minuto, mais enxuto o corte. Nunca ultrapasse o que o roteiro e a fala permitem, não invente falas e não copie conteúdo da referência.
${linhas.join("\n")}

---

`;
}
