import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { adicionarEstiloPronto, ESTILOS_PRONTOS, idDoPronto, medidasDoPronto } from "./estilos-prontos.js";
import { EFEITOS_DO_ESTILO, VisualSchema } from "./estilo-visual-meta.js";
import { MedidasSchema, listarEstilos } from "./referencia-estilo.js";
import { workspacePaths } from "./workspace.js";

describe("estilos prontos", () => {
  it("todos têm visual e medidas válidos e só usam efeitos que o render aplica", () => {
    expect(new Set(ESTILOS_PRONTOS.map((e) => e.id)).size).toBe(ESTILOS_PRONTOS.length);
    for (const e of ESTILOS_PRONTOS) {
      expect(() => VisualSchema.parse(e.visual)).not.toThrow();
      expect(() => MedidasSchema.parse(medidasDoPronto(e))).not.toThrow();
      for (const id of [...e.visual.efeitos.ligar, ...e.visual.efeitos.desligar]) expect(EFEITOS_DO_ESTILO as readonly string[]).toContain(id);
      expect(e.visual.efeitos.ligar.filter((x) => e.visual.efeitos.desligar.includes(x))).toEqual([]);
    }
  });

  it("adiciona ao projeto inativo, marcado como pronto, e não duplica", () => {
    const r = mkdtempSync(join(tmpdir(), "pronto-"));
    mkdirSync(workspacePaths(r).raiz, { recursive: true });
    const a = adicionarEstiloPronto("tech-neon", r);
    expect(a).toMatchObject({ id: idDoPronto("tech-neon"), ativo: false, pronto: true, origem: "estilo pronto" });
    expect(a.visual?.acento).toBe("#00E5FF");
    adicionarEstiloPronto("tech-neon", r);
    expect(listarEstilos(r)).toHaveLength(1);
    expect(() => adicionarEstiloPronto("nao-existe", r)).toThrow(/não encontrado/);
  });
});
