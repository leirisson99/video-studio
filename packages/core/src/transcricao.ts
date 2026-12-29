import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { refinarPalavras } from "./energia.js";
import { ehGravacaoDeTela } from "./tela-meta.js";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const VENV_PYTHON = join(REPO_ROOT, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");

export const PalavraSchema = z.object({
  palavra: z.string(),
  inicio: z.number(),
  fim: z.number(),
  prob: z.number().optional(),
});
export type Palavra = z.infer<typeof PalavraSchema>;

export const SilencioSchema = z.object({ inicio: z.number(), fim: z.number(), duracao: z.number() });
export type Silencio = z.infer<typeof SilencioSchema>;

/** Nível de áudio (RMS, dB) a cada `passo` segundos. Serve para achar onde a fala realmente começa e termina. */
export const EnergiaSchema = z.object({ passo: z.number(), db: z.array(z.number()) });
export type Energia = z.infer<typeof EnergiaSchema>;

export const TranscricaoSchema = z.object({
  arquivo: z.string(),
  idioma: z.string(),
  duracao: z.number(),
  modelo: z.string(),
  prompt: z.string().optional(),
  palavras: z.array(PalavraSchema),
  segmentos: z.array(z.object({ inicio: z.number(), fim: z.number(), texto: z.string() })),
  silencios: z.array(SilencioSchema).default([]),
  energia: EnergiaSchema.optional(),
});
export type Transcricao = z.infer<typeof TranscricaoSchema>;

const EXT_VIDEO = new Set([".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi"]);

/** Aceita um arquivo ou uma pasta com vários takes. Ordem alfabética. Gravações de tela (nome com "tela") não são takes. */
export function listarBrutos(caminho: string): string[] {
  if (!existsSync(caminho)) throw new Error(`Bruto não encontrado: ${caminho}`);
  if (statSync(caminho).isFile()) return [resolve(caminho)];
  return readdirSync(caminho)
    .filter((f) => EXT_VIDEO.has(extname(f).toLowerCase()) && !ehGravacaoDeTela(f))
    .sort()
    .map((f) => resolve(caminho, f));
}

export function whisperDisponivel(): boolean {
  if (!existsSync(VENV_PYTHON)) return false;
  return spawnSync(VENV_PYTHON, ["-c", "import faster_whisper"]).status === 0;
}

/** RMS em dB por janela de `passo` segundos (áudio mono 16 kHz decodificado pelo ffmpeg). */
export function calcularEnergia(video: string, passo = 0.02): Energia {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", video, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], { maxBuffer: 1024 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error("ffmpeg falhou ao ler o áudio. Rode `videos doctor`.");
  const buf = r.stdout;
  const amostras = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4));
  const janela = Math.round(16000 * passo);
  const db: number[] = [];
  for (let i = 0; i + janela <= amostras.length; i += janela) {
    let soma = 0;
    for (let j = i; j < i + janela; j++) soma += amostras[j] * amostras[j];
    const rms = Math.sqrt(soma / janela);
    db.push(rms > 0 ? Math.max(-90, Math.round(20 * Math.log10(rms) * 10) / 10) : -90);
  }
  return { passo, db };
}

/** Interpreta a saída do filtro silencedetect do ffmpeg. */
export function parseSilencios(stderr: string, duracaoTotal?: number): Silencio[] {
  const out: Silencio[] = [];
  let inicio: number | undefined;
  for (const l of stderr.split("\n")) {
    const s = /silence_start:\s*(-?[\d.]+)/.exec(l);
    if (s) inicio = Math.max(0, Number(s[1]));
    const e = /silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/.exec(l);
    if (e && inicio !== undefined) {
      out.push({ inicio, fim: Number(e[1]), duracao: Number(e[2]) });
      inicio = undefined;
    }
  }
  // silêncio que vai até o fim do arquivo não tem silence_end
  if (inicio !== undefined && duracaoTotal && duracaoTotal > inicio) {
    out.push({ inicio, fim: duracaoTotal, duracao: +(duracaoTotal - inicio).toFixed(3) });
  }
  return out;
}

/** Pico de volume em dB, via volumedetect. */
export function picoDb(video: string): number | undefined {
  const r = spawnSync("ffmpeg", ["-nostats", "-i", video, "-vn", "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const m = /max_volume:\s*(-?[\d.]+) dB/.exec(r.stderr ?? "");
  return m ? Number(m[1]) : undefined;
}

/** Limiar de silêncio relativo ao nível da fala: pico − 22 dB, entre −60 e −25 dB. */
export function limiarAdaptativo(pico: number | undefined): number {
  if (pico === undefined) return -35;
  return Math.min(-25, Math.max(-60, Math.round(pico - 22)));
}

export function detectarSilencios(video: string, opts: { ruidoDb?: number; minimo?: number; duracao?: number } = {}): Silencio[] {
  const { minimo = 0.4, duracao } = opts;
  const ruidoDb = opts.ruidoDb ?? limiarAdaptativo(picoDb(video));
  const r = spawnSync(
    "ffmpeg",
    ["-nostats", "-i", video, "-vn", "-af", `silencedetect=noise=${ruidoDb}dB:d=${minimo}`, "-f", "null", "-"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  if (r.error) throw new Error("ffmpeg não encontrado. Rode `videos doctor`.");
  return parseSilencios(r.stderr, duracao);
}

export function transcreverArquivo(
  video: string,
  opts: { modelo?: string; idioma?: string; prompt?: string; aoProgresso?: (linha: string) => void } = {},
): Promise<Transcricao> {
  const { modelo = "medium", idioma = "pt", prompt, aoProgresso } = opts;
  if (!whisperDisponivel()) throw new Error("faster-whisper não instalado. Rode `videos instalar-whisper`.");
  return new Promise((ok, falha) => {
    const p = spawn(VENV_PYTHON, [join(REPO_ROOT, "scripts", "transcrever.py"), video, "--modelo", modelo, "--idioma", idioma, "--dispositivo", "cpu", ...(prompt ? ["--prompt", prompt] : [])]);
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => {
      err += d;
      aoProgresso?.(String(d).trimEnd());
    });
    p.on("error", falha);
    p.on("close", (code) => {
      if (code !== 0) return falha(new Error(`Whisper falhou (${code}):\n${err.slice(-800)}`));
      try {
        const bruto = JSON.parse(out);
        const energia = calcularEnergia(video);
        const palavras = refinarPalavras(bruto.palavras, energia);
        ok(TranscricaoSchema.parse({ ...bruto, palavras, arquivo: video, prompt, silencios: detectarSilencios(video, { duracao: bruto.duracao }), energia }));
      } catch (e) {
        falha(e);
      }
    });
  });
}
