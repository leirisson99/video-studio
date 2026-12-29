import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { marcarRecorte, recorteValido } from "./recorte.js";

function projetoFalso(cortes: string) {
  const dir = mkdtempSync(join(tmpdir(), "rec-"));
  mkdirSync(join(dir, "assets"));
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=gray:s=64x64:d=1", "-pix_fmt", "yuv420p", join(dir, "assets", "bruto-cortado.mp4")]);
  writeFileSync(join(dir, "assets", "cortes.json"), cortes);
  return dir;
}

describe("recorte da pessoa", () => {
  it("só vale enquanto os cortes do vídeo forem os mesmos", () => {
    const dir = projetoFalso("[1]");
    expect(recorteValido(dir)).toBe(false); // ainda não recortado
    writeFileSync(join(dir, "assets", "pessoa.webm"), "x");
    writeFileSync(join(dir, "assets", "pessoa.json"), JSON.stringify({ cortes: "", duracao: 1 }));
    expect(recorteValido(dir)).toBe(false); // marca vazia não vale
    marcarRecorte(dir);
    expect(recorteValido(dir)).toBe(true);
    writeFileSync(join(dir, "assets", "cortes.json"), "[2]"); // o plano mudou e o vídeo foi cortado de novo
    expect(recorteValido(dir)).toBe(false);
  });
});
