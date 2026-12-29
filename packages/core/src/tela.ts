import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { sondar } from "./corte.js";
import type { Segmento } from "./legendas.js";
import { ehGravacaoDeTela, janelasDeTela, montarFiltroDeTela, parearTelas, tamanhoDaTela, type JanelaDeTela } from "./tela-meta.js";
import { workspacePaths } from "./workspace.js";

export * from "./tela-meta.js";

const EXT = new Set([".mp4", ".mov", ".mkv", ".webm", ".m4v"]);

/** Gravações de tela que acompanham o bruto (na mesma pasta), pareadas com os takes: nome do take → caminho da tela. */
export function telasDoBruto(bruto: string, takes: string[]): Map<string, string> {
  const pasta = existsSync(bruto) && statSync(bruto).isDirectory() ? bruto : dirname(resolve(bruto));
  const telas = readdirSync(pasta).filter((f) => EXT.has(extname(f).toLowerCase()) && ehGravacaoDeTela(f)).sort();
  const pares = parearTelas(takes.map((t) => basename(t)), telas);
  return new Map([...pares].map(([take, tela]) => [take, join(pasta, tela)]));
}

/** Deslocamentos (s) de cada gravação de tela em relação à câmera, de saida/<slug>/tela.json: { "take.mp4": 0.4 }. */
export function deslocamentosDeTela(slug: string, raiz = process.cwd()): Record<string, number> {
  const f = join(workspacePaths(raiz).episodio(slug), "tela.json");
  if (!existsSync(f)) return {};
  try { return JSON.parse(readFileSync(f, "utf8")).deslocamentos ?? {}; } catch { return {}; }
}

export interface TelaCortada { arquivo: string; largura: number; altura: number; janelas: JanelaDeTela[]; avisos: string[] }

/** Corta a gravação de tela nos mesmos trechos do vídeo da câmera (sem áudio). Nunca altera os arquivos originais. */
export function cortarTela(segmentos: Segmento[], telaDoTake: Map<string, string>, saida: string, deslocamentos: Record<string, number> = {}, fps = 30): TelaCortada {
  const avisos: string[] = [];
  const usados = segmentos.filter((s) => telaDoTake.has(s.arquivo));
  if (!usados.length) return { arquivo: saida, largura: 0, altura: 0, janelas: [], avisos };
  const arquivos = [...new Set(usados.map((s) => telaDoTake.get(s.arquivo)!))];
  const primeiro = sondar(arquivos[0]);
  const tam = tamanhoDaTela(primeiro.largura, primeiro.altura);
  for (const take of new Set(usados.map((s) => s.arquivo))) {
    const dur = sondar(telaDoTake.get(take)!).duracao;
    const fim = Math.max(...usados.filter((s) => s.arquivo === take).map((s) => s.origemFim - (deslocamentos[take] ?? 0)));
    if (fim > dur + 0.5) avisos.push(`A gravação de tela de ${take} é mais curta que a câmera (${dur.toFixed(1)} s contra ${fim.toFixed(1)} s usados): o fim do trecho fica parado. Confira se as duas começaram juntas; se não, ajuste em tela.json.`);
  }
  mkdirSync(dirname(saida), { recursive: true });
  const filtro = montarFiltroDeTela(segmentos, telaDoTake, arquivos, tam, deslocamentos, fps);
  const r = spawnSync("ffmpeg", ["-y", "-v", "error", ...arquivos.flatMap((a) => ["-i", a]), "-filter_complex", filtro, "-map", "[v]", "-an", "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-g", String(fps), "-pix_fmt", "yuv420p", "-movflags", "+faststart", saida], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg falhou ao cortar a gravação de tela: ${r.stderr}`);
  return { arquivo: saida, ...tam, janelas: janelasDeTela(segmentos, telaDoTake, fps), avisos };
}
