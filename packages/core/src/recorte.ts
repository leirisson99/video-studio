import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { VERSAO_HYPERFRAMES, type Rosto } from "./projeto.js";
import { sondar } from "./corte.js";

/**
 * Recorte da pessoa (para o texto passar atrás dela). Usa o `hyperframes remove-background`,
 * que roda no computador (modelo u2net_human_seg, baixado na primeira vez).
 * Cria `assets/pessoa.webm` (VP9 com transparência) ao lado do vídeo cortado.
 */

const VIDEO = (dir: string) => join(dir, "assets", "bruto-cortado.mp4");
const PESSOA = (dir: string) => join(dir, "assets", "pessoa.webm");
const MARCA = (dir: string) => join(dir, "assets", "pessoa.json");

interface Marca {
  cortes: string;
  duracao: number;
  rosto?: Rosto;
}

/** Os cortes (assets/cortes.json) dizem de onde cada trecho veio: se mudam, o recorte não acompanha mais o vídeo. */
const assinatura = (dir: string): Marca => {
  const f = join(dir, "assets", "cortes.json");
  return { cortes: existsSync(f) ? createHash("sha1").update(readFileSync(f)).digest("hex") : "", duracao: Math.round(sondar(VIDEO(dir)).duracao * 100) / 100 };
};

/** Registra que `assets/pessoa.webm` foi feito a partir do vídeo cortado atual. */
export function marcarRecorte(projetoDir: string) {
  writeFileSync(MARCA(projetoDir), JSON.stringify({ ...assinatura(projetoDir), rosto: medirRosto(projetoDir) }));
}

const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

/** Onde está o rosto (mediana de algumas amostras, medidas pelo `hyperframes measure face`). */
export function medirRosto(projetoDir: string): Rosto | undefined {
  const r = spawnSync("npx", ["--yes", `hyperframes@${VERSAO_HYPERFRAMES}`, "measure", "face", VIDEO(projetoDir), "--samples", "8"], { cwd: projetoDir, encoding: "utf8", timeout: 120_000 });
  try {
    const j = JSON.parse(r.stdout.slice(r.stdout.indexOf("{"))) as { boxes?: { box: number[] }[] };
    const caixas = (j.boxes ?? []).map((b) => b.box).filter((b) => b.length === 4);
    if (!caixas.length) return undefined;
    return { x: mediana(caixas.map((b) => b[0])), y: mediana(caixas.map((b) => b[1])), w: mediana(caixas.map((b) => b[2])), h: mediana(caixas.map((b) => b[3])) };
  } catch {
    return undefined;
  }
}

/** Posição do rosto guardada junto do recorte; mede agora se ainda não estiver guardada. */
export function rostoDoRecorte(projetoDir: string): Rosto | undefined {
  if (!recorteValido(projetoDir)) return undefined;
  const m = JSON.parse(readFileSync(MARCA(projetoDir), "utf8")) as Marca;
  if (m.rosto) return m.rosto;
  const rosto = medirRosto(projetoDir);
  if (rosto) writeFileSync(MARCA(projetoDir), JSON.stringify({ ...m, rosto }));
  return rosto;
}

/** O recorte só vale para o vídeo cortado de que saiu. Se o plano mudou e o vídeo foi cortado de novo, ele fica velho. */
export function recorteValido(projetoDir: string): boolean {
  if (!existsSync(VIDEO(projetoDir)) || !existsSync(PESSOA(projetoDir)) || !existsSync(MARCA(projetoDir))) return false;
  try {
    const m = JSON.parse(readFileSync(MARCA(projetoDir), "utf8")) as Marca;
    const a = assinatura(projetoDir);
    return m.cortes !== "" && m.cortes === a.cortes && Math.abs(m.duracao - a.duracao) < 0.02;
  } catch {
    return false;
  }
}

export function recortarPessoa(projetoDir: string, opts: { aoProgresso?: (linha: string) => void } = {}): Promise<{ arquivo: string; segundos: number }> {
  if (!existsSync(VIDEO(projetoDir))) return Promise.reject(new Error("Corte o vídeo primeiro (videos projeto)."));
  const t0 = Date.now();
  return new Promise((ok, falha) => {
    const p = spawn("npx", ["--yes", `hyperframes@${VERSAO_HYPERFRAMES}`, "remove-background", VIDEO(projetoDir), "-o", PESSOA(projetoDir), "--quality", "best"], { cwd: projetoDir, stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    const linha = (d: Buffer) => opts.aoProgresso?.(d.toString().trim());
    p.stdout.on("data", linha);
    p.stderr.on("data", (d: Buffer) => {
      err += d;
      linha(d);
    });
    p.on("error", falha);
    p.on("close", (c) => {
      if (c !== 0 || !existsSync(PESSOA(projetoDir))) return falha(new Error(`O recorte falhou (código ${c}). ${err.split("\n").filter(Boolean).slice(-3).join(" ")}`));
      marcarRecorte(projetoDir);
      ok({ arquivo: PESSOA(projetoDir), segundos: Math.round((Date.now() - t0) / 1000) });
    });
  });
}
