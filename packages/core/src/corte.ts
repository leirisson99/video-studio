import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Estilo } from "./estilo.js";
import type { Segmento } from "./legendas.js";

export interface InfoVideo {
  largura: number;
  altura: number;
  duracao: number;
}

export function sondar(arquivo: string): InfoVideo {
  const r = spawnSync(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", arquivo],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`ffprobe falhou em ${arquivo}: ${r.stderr}`);
  const j = JSON.parse(r.stdout);
  return { largura: j.streams[0].width, altura: j.streams[0].height, duracao: Number(j.format.duration) };
}

const par = (n: number) => Math.round(n / 2) * 2;
const FADE = 0.006;

/**
 * Filtro único: corta cada trecho do seu arquivo, uniformiza tamanho/fps/áudio e concatena.
 * `entradas` é a ordem dos arquivos como foram passados ao ffmpeg (-i).
 */
export function montarFiltro(segmentos: Segmento[], entradas: string[], largura: number, altura: number, fps = 30): string {
  const w = par(largura);
  const h = par(altura);
  const partes: string[] = [];
  segmentos.forEach((s, i) => {
    const k = entradas.indexOf(s.arquivo);
    if (k < 0) throw new Error(`Arquivo sem entrada: ${s.arquivo}`);
    const quadros = s.quadros ?? Math.max(1, Math.round((s.origemFim - s.origemInicio) * fps));
    const dur = quadros / fps;
    const a = s.origemInicio.toFixed(3);
    partes.push(
      // lê um pouco além do fim e corta em exatamente N quadros: o trim por tempo sozinho arredonda para mais
      `[${k}:v]trim=start=${a}:duration=${(dur + 0.2).toFixed(3)},setpts=PTS-STARTPTS,scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=${fps},trim=end_frame=${quadros},setpts=PTS-STARTPTS,setsar=1[v${i}]`,
      // áudio com duração exata (N/fps s = 1600·N amostras a 48 kHz); fades de 6 ms nas emendas evitam estalo
      `[${k}:a]atrim=start=${a}:duration=${dur.toFixed(6)},asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:d=${FADE},afade=t=out:st=${Math.max(0, dur - FADE).toFixed(6)}:d=${FADE}[a${i}]`,
    );
  });
  const juntos = segmentos.map((_, i) => `[v${i}][a${i}]`).join("");
  partes.push(`${juntos}concat=n=${segmentos.length}:v=1:a=1[v][a]`);
  return partes.join(";");
}

export interface MedidaLoudnorm {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

/** Lê o JSON que o loudnorm imprime ao final do stderr. */
export function parseLoudnorm(stderr: string): MedidaLoudnorm {
  const i = stderr.lastIndexOf("{");
  const j = stderr.lastIndexOf("}");
  if (i < 0 || j < i) throw new Error("loudnorm não devolveu medidas.");
  return JSON.parse(stderr.slice(i, j + 1));
}

export function cadeiaDeAudio(e: Pick<Estilo, "audio">, m?: MedidaLoudnorm): string {
  const base = `highpass=f=80,afftdn,loudnorm=I=${e.audio.lufs}:TP=${e.audio.picoDb}:LRA=11`;
  return m
    ? `${base}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
    : `${base}:print_format=json`;
}

function ffmpeg(args: string[]) {
  const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-nostats", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg falhou:\n${(r.stderr ?? "").slice(-1500)}`);
  return r.stderr;
}

export interface ResultadoCorte extends InfoVideo {
  arquivo: string;
  loudness: { antes: number; alvo: number };
}

/**
 * Gera o vídeo editado: junta os cortes e trata o áudio (graves, ruído, loudnorm em duas passadas).
 * O resultado vira a trilha principal do projeto hyperframes. Nunca altera os brutos.
 */
export function cortarVideo(
  segmentos: Segmento[],
  caminhos: Map<string, string>,
  saida: string,
  estilo: Pick<Estilo, "audio">,
  opts: { fps?: number; dirTmp: string },
): ResultadoCorte {
  if (!segmentos.length) throw new Error("Nenhum trecho para cortar.");
  const nomes = [...new Set(segmentos.map((s) => s.arquivo))];
  const caminhoDe = (n: string) => {
    const c = caminhos.get(n);
    if (!c) throw new Error(`Bruto não encontrado: ${n}`);
    return c;
  };
  const ref = sondar(caminhoDe(nomes[0])); // o tamanho do primeiro take vale para todos
  const filtro = montarFiltro(segmentos, nomes, ref.largura, ref.altura, opts.fps ?? 30);

  mkdirSync(opts.dirTmp, { recursive: true });
  mkdirSync(dirname(saida), { recursive: true });
  const tmp = join(opts.dirTmp, "cortado.mkv");
  try {
    ffmpeg([
      ...nomes.flatMap((n) => ["-i", caminhoDe(n)]),
      "-filter_complex", filtro, "-map", "[v]", "-map", "[a]",
      "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-g", String(opts.fps ?? 30), "-pix_fmt", "yuv420p",
      "-c:a", "pcm_s16le", tmp,
    ]);
    const medida = parseLoudnorm(ffmpeg(["-i", tmp, "-vn", "-af", cadeiaDeAudio(estilo), "-f", "null", "-"]));
    ffmpeg([
      "-i", tmp, "-map", "0:v", "-map", "0:a", "-c:v", "copy",
      "-af", cadeiaDeAudio(estilo, medida), "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
      "-movflags", "+faststart", saida,
    ]);
    const info = sondar(saida);
    return { ...info, arquivo: saida, loudness: { antes: Number(medida.input_i), alvo: estilo.audio.lufs } };
  } finally {
    rmSync(tmp, { force: true });
  }
}
