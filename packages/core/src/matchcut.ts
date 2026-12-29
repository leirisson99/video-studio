import { spawnSync } from "node:child_process";
import type { Segmento } from "./legendas.js";
import type { RostosNaTroca } from "./matchcut-meta.js";
import type { Rosto } from "./projeto.js";
import { VERSAO_HYPERFRAMES } from "./projeto.js";

const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

function medirJanela(video: string, cwd: string, inicio: number, fim: number): Rosto | undefined {
  const r = spawnSync("npx", ["--yes", `hyperframes@${VERSAO_HYPERFRAMES}`, "measure", "face", video, "--start", String(Math.max(0, inicio)), "--end", String(fim), "--samples", "3"], { cwd, encoding: "utf8", timeout: 120_000 });
  try {
    const j = JSON.parse(r.stdout.slice(r.stdout.indexOf("{"))) as { boxes?: { box: number[] }[] };
    const c = (j.boxes ?? []).map((b) => b.box).filter((b) => b.length === 4);
    if (!c.length) return undefined;
    return { x: mediana(c.map((b) => b[0])), y: mediana(c.map((b) => b[1])), w: mediana(c.map((b) => b[2])), h: mediana(c.map((b) => b[3])) };
  } catch {
    return undefined;
  }
}

/** Mede o rosto logo antes e logo depois de cada troca de bloco (uns 4 s por troca). Trocas sem rosto nos dois lados ficam de fora. */
export function medirRostosNasTrocas(video: string, projetoDir: string, segmentos: Segmento[]): RostosNaTroca[] {
  const out: RostosNaTroca[] = [];
  segmentos.forEach((s, i) => {
    if (i === 0 || s.bloco === segmentos[i - 1].bloco) return;
    const t = s.destinoInicio;
    const saida = medirJanela(video, projetoDir, t - 0.5, t - 0.05);
    const entrada = medirJanela(video, projetoDir, t + 0.05, t + 0.5);
    if (saida && entrada) out.push({ i, saida, entrada });
  });
  return out;
}
