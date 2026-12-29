import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { frasesRepetidas, lerAjustes, salvarAjustes } from "./aprendizado.js";

describe("aprendizado", () => {
  it("acha frase repetida perto e ignora coincidência curta", () => {
    expect(frasesRepetidas("A pergunta chega pela metade, a pergunta chega pela metade e pronto")).toEqual(["a pergunta chega pela"]);
    expect(frasesRepetidas("eu fiz isso e depois eu fiz aquilo")).toEqual([]);
  });
  it("guarda os ajustes e recusa valor fora da faixa", () => {
    const raiz = mkdtempSync(join(tmpdir(), "aj-"));
    try {
      expect(lerAjustes(raiz).escurecer).toBe(0.2);
      salvarAjustes({ escurecer: 0.4 }, raiz);
      expect(lerAjustes(raiz)).toMatchObject({ escurecer: 0.4, escala: 1 });
      expect(() => salvarAjustes({ escala: 5 }, raiz)).toThrow();
    } finally {
      rmSync(raiz, { recursive: true, force: true });
    }
  });
});
