import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { resolverItem } from "./biblioteca.js";
import { sondar } from "./corte.js";
import { estiloDoEpisodio } from "./estilo-visual.js";
import { montarTimeline } from "./legendas.js";
import { montarCartoes } from "./projeto.js";
import type { Episodio } from "./schemas.js";
import { workspacePaths } from "./workspace.js";

/**
 * Efeitos sonoros do episódio. Cada efeito é um "cue": um som, o instante no vídeo editado e o volume.
 * Os sons podem ser GERADOS no computador pelo ffmpeg (sem direitos autorais, offline) ou ser arquivos
 * da pasta Sons da biblioteca. A mistura é feita sobre o vídeo renderizado, sem mexer na voz.
 */

export interface SomGerado {
  id: string;
  nome: string;
  descricao: string;
  /** filtro de áudio do ffmpeg (entrada lavfi) */
  lavfi: string;
}

export const SONS_GERADOS: SomGerado[] = [
  { id: "pop", nome: "Pop", descricao: "Toque curto, para a entrada de um texto.", lavfi: "aevalsrc='sin(2*PI*620*t)*exp(-24*t)*0.9':d=0.16:s=44100" },
  { id: "clique", nome: "Clique", descricao: "Estalo bem rápido, para itens de lista.", lavfi: "anoisesrc=d=0.05:c=white:a=0.7,highpass=f=2000,afade=t=out:d=0.05" },
  { id: "ding", nome: "Ding", descricao: "Sininho suave, para destacar uma ideia ou o resultado.", lavfi: "aevalsrc='(sin(2*PI*1318*t)+0.4*sin(2*PI*2637*t))*exp(-5*t)*0.55':d=0.9:s=44100" },
  { id: "whoosh", nome: "Whoosh", descricao: "Sopro, para a troca de um bloco para outro.", lavfi: "anoisesrc=d=0.6:c=pink:a=0.8,lowpass=f=3500,highpass=f=250,afade=t=in:d=0.3,afade=t=out:st=0.3:d=0.3" },
  { id: "subida", nome: "Subida", descricao: "Tom que sobe, para criar expectativa antes da virada.", lavfi: "aevalsrc='sin(2*PI*(300+900*t)*t)*0.45*min(1,t*5)':d=0.7:s=44100,afade=t=out:st=0.5:d=0.2" },
  { id: "batida", nome: "Batida", descricao: "Batida grave, para um número ou uma frase de impacto.", lavfi: "aevalsrc='sin(2*PI*(90-40*t)*t)*exp(-9*t)*0.95':d=0.4:s=44100" },
];

export const FonteSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("gerado"), id: z.string() }),
  z.object({ tipo: z.literal("biblioteca"), caminho: z.string() }),
]);
export type FonteDeSom = z.infer<typeof FonteSchema>;

export const CueSchema = z.object({
  id: z.string(),
  /** segundos no vídeo editado */
  tempo: z.number().min(0),
  fonte: FonteSchema,
  /** volume do efeito (a voz fica como está); entre -40 e 0 dB */
  volumeDb: z.number().min(-40).max(0).default(-20),
  motivo: z.string().optional(),
});
export type Cue = z.infer<typeof CueSchema>;
const SonsSchema = z.object({ cues: z.array(CueSchema).default([]) });

const arquivoSons = (slug: string, raiz: string) => join(workspacePaths(raiz).episodio(slug), "sons.json");

export function lerSons(slug: string, raiz = process.cwd()): Cue[] {
  const f = arquivoSons(slug, raiz);
  if (!existsSync(f)) return [];
  try {
    return SonsSchema.parse(JSON.parse(readFileSync(f, "utf8"))).cues.sort((a, b) => a.tempo - b.tempo);
  } catch {
    return [];
  }
}
function salvarSons(slug: string, cues: Cue[], raiz: string) {
  writeFileSync(arquivoSons(slug, raiz), JSON.stringify({ cues: [...cues].sort((a, b) => a.tempo - b.tempo) }, null, 2) + "\n");
}

const r2 = (n: number) => Math.round(n * 100) / 100;

const DO_PLANO = "plano de edição";
/** Troca os sons que o plano de edição pôs; os que a pessoa adicionou ficam. */
export function definirSonsDoPlano(slug: string, sons: { tempo: number; id: string }[], raiz = process.cwd()) {
  const meus = lerSons(slug, raiz).filter((c) => c.motivo !== DO_PLANO);
  const novos = sons.map((s) => CueSchema.parse({ id: randomUUID().slice(0, 8), tempo: r2(s.tempo), fonte: { tipo: "gerado", id: s.id }, volumeDb: -22, motivo: DO_PLANO }));
  salvarSons(slug, [...meus, ...novos], raiz);
}

/** Caminho do som gerado; cria o arquivo na primeira vez (WAV 44,1 kHz estéreo). */
export function arquivoDoSomGerado(id: string, raiz = process.cwd()): string {
  const som = SONS_GERADOS.find((s) => s.id === id);
  if (!som) throw new Error(`Som gerado desconhecido: ${id}.`);
  const dir = join(workspacePaths(raiz).raiz, "sons", ".gerados");
  const destino = join(dir, `${id}.wav`);
  if (existsSync(destino)) return destino;
  mkdirSync(dir, { recursive: true });
  const tmp = `${destino}.tmp.wav`;
  const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", som.lavfi, "-ac", "2", "-ar", "44100", tmp], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`Não consegui gerar o som "${id}": ${r.stderr.slice(-300)}`);
  renameSync(tmp, destino);
  return destino;
}

export function arquivoDaFonte(f: FonteDeSom, raiz = process.cwd()): string {
  if (f.tipo === "gerado") return arquivoDoSomGerado(f.id, raiz);
  const abs = resolverItem("sons", f.caminho, raiz);
  if (!existsSync(abs)) throw new Error(`Som não encontrado na biblioteca: ${f.caminho}`);
  return abs;
}

export function rotuloDaFonte(f: FonteDeSom): string {
  return f.tipo === "gerado" ? SONS_GERADOS.find((s) => s.id === f.id)?.nome ?? f.id : f.caminho.split("/").pop() ?? f.caminho;
}

export function adicionarCue(slug: string, e: { tempo: number; fonte: FonteDeSom; volumeDb?: number; motivo?: string }, raiz = process.cwd()): Cue {
  if (!Number.isFinite(e.tempo) || e.tempo < 0) throw new Error("O instante precisa ser um número de segundos maior ou igual a zero.");
  const f = e.fonte;
  if (f.tipo === "gerado" && !SONS_GERADOS.some((s) => s.id === f.id)) throw new Error("Som desconhecido.");
  if (e.fonte.tipo === "biblioteca") arquivoDaFonte(e.fonte, raiz); // confere que existe e está dentro da pasta
  const cue = CueSchema.parse({ id: randomUUID().slice(0, 8), tempo: r2(e.tempo), fonte: e.fonte, volumeDb: e.volumeDb ?? -20, motivo: e.motivo });
  salvarSons(slug, [...lerSons(slug, raiz), cue], raiz);
  return cue;
}

export function editarCue(slug: string, id: string, mud: { tempo?: number; volumeDb?: number; fonte?: FonteDeSom }, raiz = process.cwd()): Cue {
  const cues = lerSons(slug, raiz);
  const c = cues.find((x) => x.id === id);
  if (!c) throw new Error("Efeito não encontrado.");
  if (mud.tempo !== undefined) c.tempo = r2(Math.max(0, mud.tempo));
  if (mud.volumeDb !== undefined) c.volumeDb = Math.min(0, Math.max(-40, mud.volumeDb));
  if (mud.fonte) {
    arquivoDaFonte(mud.fonte, raiz);
    c.fonte = mud.fonte;
  }
  salvarSons(slug, cues, raiz);
  return c;
}

export function removerCue(slug: string, id: string, raiz = process.cwd()) {
  const cues = lerSons(slug, raiz);
  if (!cues.some((c) => c.id === id)) throw new Error("Efeito não encontrado.");
  salvarSons(slug, cues.filter((c) => c.id !== id), raiz);
}

const ESPACO_MIN = 0.3;

/**
 * Sugestão simples e previsível (sem IA): um "pop" a cada entrada de texto na tela e um "whoosh" na troca de bloco.
 * Volumes baixos. Não repete onde já há efeito perto. Devolve os cues novos já guardados.
 */
export function sugerirCues(ep: Episodio, raiz = process.cwd()): Cue[] {
  if (ep.etapas.plano !== "concluida") throw new Error("Sem plano de cortes ainda.");
  const { segmentos, duracao } = montarTimeline(ep.plano);
  const existentes = lerSons(ep.slug, raiz);
  const candidatos: { tempo: number; id: string; db: number; motivo: string }[] = [];

  const vistos = new Set<string>();
  segmentos.forEach((s, i) => {
    if (i > 0 && !vistos.has(s.bloco) && segmentos[i - 1].bloco !== s.bloco) candidatos.push({ tempo: s.destinoInicio, id: "whoosh", db: -20, motivo: `troca para "${s.bloco}"` });
    vistos.add(s.bloco);
  });
  for (const c of montarCartoes(ep.plano, segmentos, duracao, estiloDoEpisodio(ep.slug, raiz))) {
    const tempos = c.tipo === "titulo" ? [c.inicio] : c.entradas;
    tempos.forEach((t: number, k: number) => candidatos.push({ tempo: t, id: "pop", db: -22, motivo: `texto na tela: ${(c.textos[c.tipo === "titulo" ? 0 : k] ?? "").slice(0, 40)}` }));
  }

  const novos: Cue[] = [];
  for (const c of candidatos.sort((a, b) => a.tempo - b.tempo)) {
    const t = r2(c.tempo);
    if (t < 0 || t > duracao - 0.1) continue;
    if ([...existentes, ...novos].some((x) => Math.abs(x.tempo - t) < ESPACO_MIN)) continue;
    novos.push(CueSchema.parse({ id: randomUUID().slice(0, 8), tempo: t, fonte: { tipo: "gerado", id: c.id }, volumeDb: c.db, motivo: c.motivo }));
  }
  salvarSons(ep.slug, [...existentes, ...novos], raiz);
  return novos;
}

/* ───────── mistura no vídeo ───────── */

export function filtroDeMistura(cues: { tempo: number; volumeDb: number }[]): string {
  const partes = ["[0:a]aresample=44100,aformat=channel_layouts=stereo[v]"];
  cues.forEach((c, i) => {
    const ms = Math.round(c.tempo * 1000);
    partes.push(`[${i + 1}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${ms}|${ms},volume=${c.volumeDb}dB[s${i}]`);
  });
  partes.push(`[v]${cues.map((_, i) => `[s${i}]`).join("")}amix=inputs=${cues.length + 1}:normalize=0:duration=first:dropout_transition=0,alimiter=limit=0.97[a]`);
  return partes.join(";");
}

/** Mistura os efeitos sobre o áudio do vídeo (vídeo copiado sem recodificar; a voz mantém o volume). */
export function misturarSons(entrada: string, cues: { arquivo: string; tempo: number; volumeDb: number }[], saida: string) {
  if (!cues.length) throw new Error("Sem efeitos para misturar.");
  const dur = sondar(entrada).duracao;
  const validos = cues.filter((c) => c.tempo < dur);
  const args = ["-y", "-v", "error", "-i", entrada, ...validos.flatMap((c) => ["-i", c.arquivo]), "-filter_complex", filtroDeMistura(validos), "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", saida];
  const r = spawnSync("ffmpeg", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`A mistura dos efeitos falhou: ${r.stderr.slice(-400)}`);
}

/** Cues do episódio com o arquivo de cada som, prontos para misturar. Ignora (e avisa) os que não existem mais. */
export function cuesParaMisturar(slug: string, raiz = process.cwd()): { cues: { arquivo: string; tempo: number; volumeDb: number }[]; avisos: string[] } {
  const avisos: string[] = [];
  const cues: { arquivo: string; tempo: number; volumeDb: number }[] = [];
  for (const c of lerSons(slug, raiz)) {
    try {
      cues.push({ arquivo: arquivoDaFonte(c.fonte, raiz), tempo: c.tempo, volumeDb: c.volumeDb });
    } catch (e) {
      avisos.push(e instanceof Error ? e.message : String(e));
    }
  }
  return { cues, avisos };
}

export interface ResumoDeSom { nome: string; tempo: number; volumeDb: number; origem: "gerado no computador" | "sua biblioteca" }
/** Lista dos efeitos do episódio para o relatório. */
export function resumoDosSons(slug: string, raiz = process.cwd()): ResumoDeSom[] {
  return lerSons(slug, raiz).map((c) => ({ nome: rotuloDaFonte(c.fonte), tempo: c.tempo, volumeDb: c.volumeDb, origem: c.fonte.tipo === "gerado" ? "gerado no computador" : "sua biblioteca" }));
}
