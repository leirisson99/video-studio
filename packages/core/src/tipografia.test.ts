import { describe, expect, it } from "vitest";
import { planejarFolhas, sanearReceita } from "./guia-detalhado.js";
import { enquadramentos, sanearBlocos } from "./tipografia.js";

describe("tipografia mista", () => {
  it("só troca o plano depois de 2 s", () => {
    const r = enquadramentos([{ quadros: 30 }, { quadros: 45 }, { quadros: 30 }, { quadros: 90 }]);
    expect(r.map((s) => s.enquadramento)).toEqual(["fechado", "fechado", "aberto", "aberto"]);
    expect(r[1]).toMatchObject({ clipe: 1, inicio: 1, fim: 2.5 });
  });
  it("descarta linhas fora do vídeo e blocos vazios", () => {
    const linha = (t: number, texto = "a") => ({ t, texto, papel: "k" as const });
    const r = sanearBlocos([{ posicao: "baixo", atras: false, linhas: [linha(1), linha(9)] }, { posicao: "topo", atras: true, linhas: [linha(1, "  ")] }], 5);
    expect(r).toHaveLength(1);
    expect(r[0].linhas).toEqual([linha(1)]);
  });
  it("descarta cor ilegível e limita o tamanho da receita", () => {
    expect(sanearReceita({ destaqueDe: "#101010", destaqueAte: "#ffffff", escala: 3, posicao: "acima" })).toEqual({ escala: 1.3, posicao: "acima" });
    expect(sanearReceita({ destaqueDe: "#ffe100", destaqueAte: "#ff8a00", escala: 1, posicao: "auto" }).destaque).toEqual(["#ffe100", "#ff8a00"]);
  });
  it("monta a folha de transições só quando há cortes", () => {
    expect(planejarFolhas(10, []).map((f) => f.arquivo)).not.toContain("transicoes.png");
    expect(planejarFolhas(10, [2]).at(-1)!.instantes).toHaveLength(4);
  });
});
