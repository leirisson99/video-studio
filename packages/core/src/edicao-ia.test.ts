import { describe, expect, it } from "vitest";
import { cortarIntervalo } from "./edicao.js";
import { prepararOperacoes, type Operacao } from "./edicao-ia-meta.js";
import { promptDeEdicao } from "./edicao-ia.js";
import type { BlocoPlano } from "./schemas.js";

const plano = (): BlocoPlano[] => [
  { nome: "Gancho", pulado: false, cortes: [{ arquivo: "a.mp4", inicio: 1, fim: 6 }], tela: [], descartes: [], duracao: 5 },
  { nome: "Contexto", pulado: false, cortes: [{ arquivo: "a.mp4", inicio: 8, fim: 12 }, { arquivo: "a.mp4", inicio: 14, fim: 18 }], tela: [], descartes: [], duracao: 8 },
];
const op = (o: Partial<Operacao>): Operacao => ({ tipo: "cortar", bloco: "Gancho", trecho: 1, de: null, ate: null, motivo: "x", ...o });

describe("cortarIntervalo", () => {
  it("tira do começo, do fim e do meio", () => {
    expect(cortarIntervalo(plano(), "Gancho", 0, 1, 2)[0].cortes).toEqual([{ arquivo: "a.mp4", inicio: 2, fim: 6 }]);
    expect(cortarIntervalo(plano(), "Gancho", 0, 5, 6)[0].cortes).toEqual([{ arquivo: "a.mp4", inicio: 1, fim: 5 }]);
    const m = cortarIntervalo(plano(), "Gancho", 0, 2, 3)[0];
    expect(m.cortes).toEqual([{ arquivo: "a.mp4", inicio: 1, fim: 2 }, { arquivo: "a.mp4", inicio: 3, fim: 6 }]);
    expect(m.duracao).toBe(4);
  });
  it("recusa intervalo fora do trecho", () => {
    expect(() => cortarIntervalo(plano(), "Gancho", 0, 0, 2)).toThrow(/fora do trecho/);
  });
});

describe("prepararOperacoes", () => {
  it("ordena do fim para o começo, para uma mudança não deslocar a outra", () => {
    const r = prepararOperacoes(plano(), [op({ de: 2, ate: 3 }), op({ de: 4, ate: 5 })]);
    expect(r.validas.map((o) => o.de)).toEqual([4, 2]);
    expect(r.plano[0].cortes).toHaveLength(3);
    expect(r.descartadas).toHaveLength(0);
  });
  it("descarta o que não se aplica e não deixa o bloco vazio", () => {
    const r = prepararOperacoes(plano(), [op({ tipo: "remover" }), op({ bloco: "Inexistente" }), op({ trecho: 9, de: 1, ate: 2 }), op({ tipo: "cortar", de: null, ate: null })]);
    expect(r.validas).toHaveLength(0);
    expect(r.descartadas).toHaveLength(4);
  });
  it("remove um trecho quando há outro no bloco", () => {
    const r = prepararOperacoes(plano(), [op({ tipo: "remover", bloco: "Contexto", trecho: 2 })]);
    expect(r.plano[1].cortes).toHaveLength(1);
  });
  it("o prompt traz as palavras com tempo e proíbe inventar", () => {
    const p = promptDeEdicao("tire o éé", [{ bloco: "Gancho", trecho: 1, arquivo: "a.mp4", inicio: 1, fim: 6, palavras: [{ t: "éé", i: 1.2, f: 1.5 }] }]);
    expect(p).toContain("[1.20-1.50]éé");
    expect(p).toMatch(/Não invente/);
  });
});
