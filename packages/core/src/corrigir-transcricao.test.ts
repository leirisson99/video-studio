import { describe, expect, it } from "vitest";
import { aplicarCorrecoes } from "./corrigir-transcricao.js";

const p = (palavra: string, inicio: number) => ({ palavra, inicio, fim: inicio + 1 });
const t = { arquivo: "a.mp4", idioma: "pt", duracao: 5, modelo: "medium", silencios: [], segmentos: [{ inicio: 0, fim: 5, texto: "sou Dave com canhá" }], palavras: [p("sou", 0), p("Dave", 1), p("com", 2), p("canhá", 3)] };

describe("correção da transcrição", () => {
  it("troca as palavras sem sair do tempo do trecho", () => {
    const [r] = aplicarCorrecoes([t], [{ take: 1, de: 1, ate: 1, texto: "dev" }, { take: 1, de: 3, ate: 3, texto: "a IA" }]);
    expect(r.palavras.map((x) => x.palavra)).toEqual(["sou", "dev", "com", "a", "IA"]);
    expect(r.palavras[3].inicio).toBe(3);
    expect(r.palavras[4].fim).toBeCloseTo(4);
    expect(r.segmentos[0].texto).toBe("sou dev com a IA");
  });
  it("ignora número fora da faixa, texto vazio e reescrita longa", () => {
    const [r] = aplicarCorrecoes([t], [{ take: 1, de: 9, ate: 9, texto: "x" }, { take: 1, de: 0, ate: 0, texto: " " }, { take: 1, de: 2, ate: 2, texto: "uma frase inteira que ninguém disse aqui" }]);
    expect(r.palavras).toEqual(t.palavras);
  });
});
