import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { limiarAdaptativo, listarBrutos, parseSilencios } from "./transcricao.js";

describe("parseSilencios", () => {
  const saida = `
[silencedetect @ 0x1] silence_start: 1.5
[silencedetect @ 0x1] silence_end: 2.25 | silence_duration: 0.75
[silencedetect @ 0x1] silence_start: 9.1
`;
  it("lê pares início/fim e fecha o silêncio final", () => {
    expect(parseSilencios(saida, 10)).toEqual([
      { inicio: 1.5, fim: 2.25, duracao: 0.75 },
      { inicio: 9.1, fim: 10, duracao: 0.9 },
    ]);
  });
});

describe("listarBrutos", () => {
  it("lista só vídeos de uma pasta, em ordem", () => {
    const d = mkdtempSync(join(tmpdir(), "vs-"));
    for (const f of ["b.mp4", "a.mov", "nota.txt"]) writeFileSync(join(d, f), "");
    expect(listarBrutos(d).map((p) => p.split("/").pop())).toEqual(["a.mov", "b.mp4"]);
  });
  it("erra se não existe", () => {
    expect(() => listarBrutos("/nao/existe")).toThrow();
  });
});

describe("limiarAdaptativo", () => {
  it("acompanha o nível da fala, com limites", () => {
    expect(limiarAdaptativo(-22.5)).toBe(-44);
    expect(limiarAdaptativo(-1)).toBe(-25);
    expect(limiarAdaptativo(-60)).toBe(-60);
    expect(limiarAdaptativo(undefined)).toBe(-35);
  });
});
