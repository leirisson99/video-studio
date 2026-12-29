import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EFEITOS_PADRAO, adicionarEfeito, aceitarSugestaoDeEfeito, ajustarEfeito, excluirEfeito, filtrarEfeitos, listarEfeitos, listarSugestoesDeEfeito, paginar, recusarSugestaoDeEfeito, restaurarEfeito, sugerirEfeito, valorDoEfeito } from "./efeitos.js";

const raiz = () => mkdtempSync(join(tmpdir(), "efx-"));

describe("biblioteca de efeitos", () => {
  it("o catálogo padrão tem ids únicos e parâmetros dentro dos limites", () => {
    expect(new Set(EFEITOS_PADRAO.map((e) => e.id)).size).toBe(EFEITOS_PADRAO.length);
    for (const e of EFEITOS_PADRAO) for (const p of e.parametros) {
      if (p.min !== undefined) expect(p.valor).toBeGreaterThanOrEqual(p.min);
      if (p.max !== undefined) expect(p.valor).toBeLessThanOrEqual(p.max);
    }
  });
  it("ajusta números e liga/desliga sem mexer no catálogo", () => {
    const r = raiz();
    ajustarEfeito("zoom-in", { valores: { escala: 1.4 }, ativo: false }, r);
    const z = listarEfeitos(r).find((e) => e.id === "zoom-in")!;
    expect(z.ativo).toBe(false);
    expect(valorDoEfeito("zoom-in", "escala", r)).toBe(1.4);
    expect(EFEITOS_PADRAO.find((e) => e.id === "zoom-in")!.parametros[0].valor).toBe(1.25);
    restaurarEfeito("zoom-in", r);
    expect(valorDoEfeito("zoom-in", "escala", r)).toBe(1.25);
  });
  it("recusa valor fora dos limites e parâmetro desconhecido", () => {
    const r = raiz();
    expect(() => ajustarEfeito("grain", { valores: { opacidade: 5 } }, r)).toThrow(/entre/);
    expect(() => ajustarEfeito("grain", { valores: { x: 1 } }, r)).toThrow(/desconhecido/);
    expect(() => ajustarEfeito("nao-existe", {}, r)).toThrow(/não encontrado/);
  });
  it("cria efeito próprio, gera id livre e exclui só os próprios", () => {
    const r = raiz();
    const a = adicionarEfeito({ nome: "Zoom in", categoria: "camera", previa: "zoom-in", descricao: "", uso: "", parametros: [] }, r);
    expect(a.id).toBe("zoom-in-2");
    expect(a.origem).toBe("manual");
    expect(() => excluirEfeito("zoom-in", r)).toThrow(/criados por você/);
    excluirEfeito(a.id, r);
    expect(listarEfeitos(r).some((e) => e.id === a.id)).toBe(false);
  });
  it("sugestão só entra na biblioteca depois do aceite", () => {
    const r = raiz();
    const s = sugerirEfeito({ efeito: { nome: "Tremida na batida", categoria: "camera", descricao: "", uso: "", parametros: [], previa: "glitch", status: "planejado" }, motivo: "Visto no vídeo de referência." }, r);
    expect(listarEfeitos(r).some((e) => e.nome === "Tremida na batida")).toBe(false);
    expect(() => sugerirEfeito({ efeito: s.efeito, motivo: "de novo" }, r)).toThrow(/Já existe/);
    const ef = aceitarSugestaoDeEfeito(s.id, r);
    expect(ef.origem).toBe("aprendido");
    expect(listarSugestoesDeEfeito(r)).toHaveLength(0);
    const s2 = sugerirEfeito({ efeito: { ...s.efeito, nome: "Outro" }, motivo: "x" }, r);
    recusarSugestaoDeEfeito(s2.id, r);
    expect(listarEfeitos(r).some((e) => e.nome === "Outro")).toBe(false);
  });
  it("filtra por categoria e busca sem acento, e pagina", () => {
    expect(filtrarEfeitos(EFEITOS_PADRAO, { categoria: "camera" }).every((e) => e.categoria === "camera")).toBe(true);
    expect(filtrarEfeitos(EFEITOS_PADRAO, { busca: "TRANSIÇ" }).length).toBeGreaterThan(0);
    const p = paginar(EFEITOS_PADRAO, 2, 6);
    expect(p.itens).toHaveLength(6);
    expect(p.paginas).toBe(Math.ceil(EFEITOS_PADRAO.length / 6));
    expect(paginar(EFEITOS_PADRAO, 99, 6).pagina).toBe(p.paginas);
  });
});
