import { describe, expect, it } from "vitest";
import { analiseNoEditado, analiseParaCortes, dicasMedidas, type Analise } from "./analise-bruto.js";

const a: Analise = { takes: [{ arquivo: "a.mp4", nota: 4, observacao: "perto demais.", problemas: [{ inicio: 1, fim: 2, tipo: "olhos_fechados" }] }], dicas: [] };

describe("análise do bruto", () => {
  it("aponta o problema nas palavras do take", () => {
    const p = (inicio: number) => ({ palavra: "x", inicio, fim: inicio + 0.5 });
    const t = { arquivo: "/v/a.mp4", idioma: "pt", duracao: 3, modelo: "m", segmentos: [], silencios: [], palavras: [p(0), p(1), p(1.5), p(2.2)] };
    expect(analiseParaCortes(a, [t])).toContain("palavras 1 a 2: olhos fechados");
    expect(analiseParaCortes(undefined, [t])).toBe("");
  });
  it("leva o problema para os segundos do vídeo cortado", () => {
    const s = { bloco: "b", arquivo: "a.mp4", origemInicio: 1.5, origemFim: 4, destinoInicio: 10, quadros: 75 };
    expect(analiseNoEditado(a, [s])).toEqual(["10.0–10.5s: olhos fechados"]);
  });
  it("só aconselha o que foi medido", () => {
    expect(dicasMedidas([{ alturaDoRosto: 0.31, topoDaCabeca: 0.26, brilho: 0.6 }])).toHaveLength(1);
    expect(dicasMedidas([{ alturaDoRosto: 0.2, topoDaCabeca: 0.25, brilho: 0.6 }])).toEqual([]);
  });
});
