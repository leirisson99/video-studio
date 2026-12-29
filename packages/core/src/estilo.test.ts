import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lerEstilo, restaurarEstilo, salvarEstilo } from "./estilo.js";

describe("salvar estilo", () => {
  it("junta a mudança ao arquivo e mantém o resto", () => {
    const r = mkdtempSync(join(tmpdir(), "est-"));
    mkdirSync(join(r, "workspace"));
    writeFileSync(join(r, "workspace", "estilo.json"), JSON.stringify({ fonte: "Inter", legendas: { tamanho: 70 } }));
    salvarEstilo({ legendas: { posicao: "meio" } }, r);
    const e = lerEstilo(r);
    expect(e.fonte).toBe("Inter");
    expect(e.legendas).toMatchObject({ tamanho: 70, posicao: "meio" });
  });
  it("recusa valor inválido sem gravar", () => {
    const r = mkdtempSync(join(tmpdir(), "est-"));
    expect(() => salvarEstilo({ legendas: { posicao: "lado" as never } }, r)).toThrow();
    expect(existsSync(join(r, "workspace", "estilo.json"))).toBe(false);
  });
  it("restaurar guarda o arquivo antigo", () => {
    const r = mkdtempSync(join(tmpdir(), "est-"));
    salvarEstilo({ legendas: { posicao: "meio" } }, r);
    restaurarEstilo(r);
    expect(lerEstilo(r).legendas.posicao).toBe("topo");
    expect(existsSync(join(r, "workspace", "estilo.anterior.json"))).toBe(true);
  });
});

import { cartaoDoQuadro, topoDaLegenda as topoLeg, topoDasTelas as topoTel, zonaDoQuadro, alturaDaLegenda } from "./estilo-meta.js";
import { ESTILO_PADRAO } from "./estilo.js";
describe("layout por quadro", () => {
  const paisagem = { largura: 1920, altura: 1080 };
  it("retrato: tudo como sempre", () => {
    expect(cartaoDoQuadro()).toEqual({ esquerda: 60, largura: 960 });
    expect(zonaDoQuadro()).toEqual({ topo: 288, base: 1248 });
    expect(topoLeg({ legendas: { ...ESTILO_PADRAO.legendas, posicao: "inferior" } })).toBe(1130);
  });
  it("paisagem: cartão largo e centrado, legenda e textos dentro do quadro, sem sobrepor", () => {
    const c = cartaoDoQuadro(paisagem);
    expect(c.largura).toBe(1300);
    expect(c.esquerda * 2 + c.largura).toBe(1920);
    for (const posicao of ["topo", "meio", "inferior"] as const) {
      const e = { ...ESTILO_PADRAO, legendas: { ...ESTILO_PADRAO.legendas, posicao } };
      const lt = topoLeg(e, paisagem);
      expect(lt).toBeGreaterThanOrEqual(0);
      expect(lt + alturaDaLegenda(e.legendas.tamanho)).toBeLessThanOrEqual(1080);
      const t = topoTel(e, paisagem);
      expect(t.titulo + 250).toBeLessThanOrEqual(1080);
    }
    // legenda no topo → textos embaixo (lado oposto), sem cobrir um ao outro
    const e = { ...ESTILO_PADRAO, legendas: { ...ESTILO_PADRAO.legendas, posicao: "topo" as const } };
    expect(topoTel(e, paisagem).titulo).toBeGreaterThan(topoLeg(e, paisagem) + alturaDaLegenda(e.legendas.tamanho));
  });
});
