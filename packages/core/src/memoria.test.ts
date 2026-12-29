import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { aceitarSugestao, adicionarRegra, editarRegra, excluirRegra, exportarMemoria, importarMemoria, instrucoesDeMemoria, lerMemoria, recusarSugestao, resumirEdicoes } from "./memoria.js";
import { BlocoPlanoSchema } from "./schemas.js";
import { aprenderDoEpisodio } from "./memoria.js";
import { criarEpisodio } from "./workspace.js";

const raiz = () => mkdtempSync(join(tmpdir(), "mem-"));
const bloco = (nome: string, cortes: [number, number][], arquivo = "a.mp4") => BlocoPlanoSchema.parse({ nome, cortes: cortes.map(([inicio, fim]) => ({ arquivo, inicio, fim })) });
const fala = (_a: string, de: number, ate: number) => `fala ${de}-${ate}`;

describe("regras", () => {
  it("adiciona, edita, desliga e exclui", () => {
    const r = raiz();
    const a = adicionarRegra({ texto: "  Corte pausas   acima de 0,3 s ", categoria: "cortes" }, r);
    expect(a.texto).toBe("Corte pausas acima de 0,3 s");
    expect(() => adicionarRegra({ texto: "corte pausas acima de 0,3 s" }, r)).toThrow(/já existe/);
    expect(() => adicionarRegra({ texto: " " }, r)).toThrow(/Escreva/);
  });
  it("limites e categoria inválida", () => {
    const r = raiz();
    expect(() => adicionarRegra({ texto: "x".repeat(301) }, r)).toThrow(/longa demais/);
    expect(adicionarRegra({ texto: "ok", categoria: "inventada" }, r).categoria).toBe("outro");
  });
  it("só regras ligadas e da categoria da etapa vão para o prompt", () => {
    const r = raiz();
    const a = adicionarRegra({ texto: "Gancho de até 3 s", categoria: "gancho" }, r);
    adicionarRegra({ texto: "Sem ponto final nos títulos", categoria: "texto" }, r);
    expect(instrucoesDeMemoria("plano", r)).toContain("Gancho de até 3 s");
    expect(instrucoesDeMemoria("carrossel", r)).not.toContain("Gancho");
    expect(instrucoesDeMemoria("carrossel", r)).toContain("Sem ponto final");
    editarRegra(a.id, { ativa: false }, r);
    expect(instrucoesDeMemoria("plano", r)).not.toContain("Gancho de até 3 s");
    expect(instrucoesDeMemoria("capa", r)).toBe("");
    excluirRegra(a.id, r);
    expect(lerMemoria(r).regras).toHaveLength(1);
  });
  it("exporta e importa sem duplicar", () => {
    const r1 = raiz();
    adicionarRegra({ texto: "Regra A" }, r1);
    adicionarRegra({ texto: "Regra B" }, r1);
    const json = exportarMemoria(r1);
    const r2 = raiz();
    adicionarRegra({ texto: "Regra A" }, r2);
    expect(importarMemoria(json, r2)).toBe(1);
    expect(lerMemoria(r2).regras).toHaveLength(2);
    expect(() => importarMemoria("{", r2)).toThrow(/JSON/);
  });
});

describe("comparar o plano proposto com o final", () => {
  it("vê trechos removidos, aparados, divididos e acrescentados", () => {
    const original = [bloco("Gancho", [[1, 5], [10, 12], [20, 22]])];
    const final = [bloco("Gancho", [[1.5, 4], [14, 15]])];
    // [1,5] → aparado no início 0,5 e no fim 1; [10,12] removido; [20,22] removido; [14,15] adicionado
    const r = resumirEdicoes(original, final, fala);
    const tipos = r.blocos[0].eventos.map((e) => `${e.tipo}:${e.segundos}`);
    expect(tipos).toEqual(expect.arrayContaining(["aparado_inicio:0.5", "aparado_fim:1", "removido:2", "adicionado:1"]));
    expect(r.blocos[0].duracaoAntes).toBe(8);
    expect(r.blocos[0].duracaoDepois).toBe(3.5);
    expect(r.blocos[0].eventos.find((e) => e.tipo === "aparado_inicio")!.texto).toBe("fala 1-1.5");
  });
  it("divisão com miolo removido", () => {
    const r = resumirEdicoes([bloco("B", [[0, 10]])], [bloco("B", [[0, 4], [6, 10]])], fala);
    expect(r.blocos[0].eventos).toEqual([{ tipo: "miolo_removido", segundos: 2, texto: "fala 4-6" }]);
  });
  it("sem mudanças não há eventos e diferenças de um quadro são ignoradas", () => {
    expect(resumirEdicoes([bloco("B", [[1, 3]])], [bloco("B", [[1, 3]])], fala).totalEventos).toBe(0);
    expect(resumirEdicoes([bloco("B", [[1, 3]])], [bloco("B", [[1.03, 3]])], fala).totalEventos).toBe(0);
  });
});

describe("aprender do episódio", () => {
  it("exige aprovação e avisa quando não há o que aprender", async () => {
    const r = raiz();
    criarEpisodio("ep01-x", {}, r);
    await expect(aprenderDoEpisodio("ep01-x", { raiz: r })).rejects.toThrow(/depois de aprovar/);
    const a = await aprenderDoEpisodio("ep01-x", { raiz: r, forcar: true });
    expect(a.sugestoes).toEqual([]);
    expect(a.motivo).toMatch(/plano original/);
  });
  it("aceitar vira regra aprendida e recusar descarta", async () => {
    const r = raiz();
    // monta uma sugestão direto no arquivo (a chamada ao Claude não roda em teste)
    const { writeFileSync, mkdirSync } = await import("node:fs");
    mkdirSync(join(r, "workspace", "memoria"), { recursive: true });
    writeFileSync(join(r, "workspace", "memoria", "memoria.json"), JSON.stringify({ sugestoes: [{ id: "s1", texto: "Aparar o fim do gancho", categoria: "gancho", episodio: "ep01", evidencia: "aparou 1 s", criadaEm: "2026-01-01" }, { id: "s2", texto: "Outra", episodio: "ep01", criadaEm: "2026-01-01" }] }));
    const regra = aceitarSugestao("s1", "Apare o fim do gancho", r);
    expect(regra).toMatchObject({ origem: "aprendida", episodio: "ep01", texto: "Apare o fim do gancho", ativa: true });
    recusarSugestao("s2", r);
    const m = lerMemoria(r);
    expect(m.sugestoes).toEqual([]);
    expect(m.regras).toHaveLength(1);
    expect(() => aceitarSugestao("nao", undefined, r)).toThrow();
  });
});
